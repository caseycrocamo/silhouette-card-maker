"""Structured MTG imports. Files are staged; successful rows survive retries."""
import contextlib
import csv
import hashlib
import io
import json
from collections import OrderedDict
from concurrent.futures import Future, ThreadPoolExecutor, as_completed
from pathlib import Path
import threading
import tempfile
import uuid
from urllib.parse import urlparse
from PIL import Image
import requests
from plugins.mtg import deck_formats, mpcfill, scryfall
from plugins.mtg.common import ScryfallLanguage
from plugins.mtg.selection_options import validate_options

FORMATS = [
    {'id': 'default', 'label': 'Simple (recommended)', 'inputKind': 'text'},
    {'id': 'cubecobra_csv', 'label': 'CubeCobra CSV', 'inputKind': 'file'},
    {'id': 'scryfall_json', 'label': 'Scryfall JSON', 'inputKind': 'file'},
    {'id': 'mpcfill_xml', 'label': 'MPCFill XML', 'inputKind': 'file'},
    {'id': 'url', 'label': 'URL', 'inputKind': 'url'},
]

def descriptor():
    return {'id': 'mtg', 'label': 'Magic: The Gathering', 'formats': FORMATS, 'inputKind': 'text',
            'sourceChoices': [], 'scenarioChoices': [], 'backs': [{'id': 'front', 'label': 'Front'}, {'id': 'back', 'label': 'Back'}],
            'workflows': ['front_only', 'double_sided']}

class MtgImporter:
    MAX_RESOLVED = 2_000
    MAX_WORKERS = 4
    METADATA_BATCH_SIZE = 75

    def __init__(self, root):
        self.root = Path(root)
        self.jobs = {}
        self._local = threading.local()
        self.http = requests.Session()
        self._lock = threading.RLock()
        self._http_local = threading.local()
        self._http_local.session = self.http
        self._resolved = OrderedDict()
        self._inflight = {}
        self._aliases = {}
        self._local_faces = {}

    def cached_faces(self):
        with self._lock:
            return list(self._local_faces.values())

    def invalidate(self, cache_ids):
        released = set(cache_ids)
        with self._lock:
            for cache_id in released:
                self._local_faces.pop(cache_id, None)
            for key, value in list(self._resolved.items()):
                cards, related = value
                if any(face.get('cacheId') in released for card in cards + related
                       for face in card.get('faces', [])):
                    del self._resolved[key]
                    for alias, selection in list(self._aliases.items()):
                        if selection == key:
                            del self._aliases[alias]

    def image(self, data, name):
        target = self.root / (uuid.uuid4().hex + '.png')
        pending = getattr(self._local, 'pending_images', None)
        if pending is not None:
            pending.append(target)
        with Image.open(io.BytesIO(data)) as image:
            image.convert('RGBA').save(target, 'PNG')
        return {'cacheId': target.stem, 'contentId': hashlib.sha256(data).hexdigest(),
                'url': target.as_uri(), 'name': name}

    def download(self, url, name):
        if urlparse(url).scheme not in ('https', 'http'):
            raise ValueError('Image URL must use HTTP or HTTPS')
        response = self._get_http_session().get(url, timeout=(5, 30), headers={'User-Agent': 'silhouette-card-maker/1.3'})
        response.raise_for_status()
        return self.image(response.content, name)

    def _get_http_session(self):
        if not hasattr(self._http_local, 'session'):
            self._http_local.session = requests.Session()
        return self._http_local.session

    def parse(self, text, fmt, options=None):
        rows, errors = [], []
        def add(index, name, set_code='', number='', qty=1):
            if not name or not isinstance(qty, int) or isinstance(qty, bool) or qty < 1:
                raise ValueError('Each card needs a name and positive whole quantity')
            rows.append({'id': f'row-{len(rows)+1}', 'name': name, 'setCode': set_code or '',
                         'number': str(number or ''), 'qty': qty, 'provenance': 'scryfall'})
        if fmt in deck_formats.TEXT_FORMATS:
            deck_formats.parse_card_list(text, add, errors)
            if not rows and not errors:
                errors.append({'message': 'No cards were imported'})
            return rows, errors
        if fmt in ('cubecobra_csv', 'scryfall_json'):
            if fmt == 'cubecobra_csv':
                reader = csv.DictReader(io.StringIO(text))
                if not reader.fieldnames or 'name' not in reader.fieldnames:
                    raise ValueError('CubeCobra CSV needs a name column')
            def custom(index, name, code, number, qty, front, back):
                add(index, name, code, number, qty)
                rows[-1].update(provenance='custom', frontUrl=front, backUrl=back)
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                deck_formats.parse_deck(text, deck_formats.DeckFormat(fmt), add, image_handler=custom)
            errors.extend({'message': line} for line in output.getvalue().splitlines() if line.startswith('Error'))
        elif fmt == 'mpcfill_xml':
            def slot(index, front, name, back, back_name):
                add(index, name)
                rows[-1].update(provenance='mpcfill', frontId=front, backId=back, slot=index)
            deck_formats.parse_mpcfill_xml(text, slot)
        else:
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                if fmt == 'url':
                    deck_formats.parse_url(text, add, options)
                else:
                    deck_formats.parse_deck(text, deck_formats.DeckFormat(fmt), add)
            for line in output.getvalue().splitlines():
                if line.startswith(('Error', 'Failed', 'URL not recognized')):
                    errors.append({'message': line})
        if not rows and not errors: errors.append({'message': 'No cards were imported'})
        return rows, errors

    def _resolve(self, row, options, card_data=None):
        if row['provenance'] in ('custom', 'mpcfill'):
            if row['provenance'] == 'custom':
                front = self.download(row['frontUrl'], row['name'])
                back = self.download(row['backUrl'], row['name']+' back') if row.get('backUrl') else None
            else:
                def mpc(card_id, name):
                    data = mpcfill.get_cached_image(card_id)
                    if not data: raise ValueError('MPCFill image is unavailable')
                    return self.image(data, name)
                front = mpc(row['frontId'], row['name'])
                back = mpc(row['backId'], row['name']+' back') if row.get('backId') else None
            return [{'id': row['id'], 'name': row['name'], 'faces': [front] + ([back] if back else []),
                     'paired': bool(back), 'custom': True}], []
        cards = []
        def art(raw, index, quantity, clean_name, card_set, number, layout, all_parts=None,
                card_name=None, prefer_langs=None, front_img_dir=None, double_sided_dir=None):
            direct_image = raw.get('image_uris') or {}
            face_images = [face.get('image_uris') or {} for face in raw.get('card_faces', [])]
            printable = [direct_image] if direct_image.get('png') else face_images
            preferred_language = scryfall.to_scryfall_api_lang(prefer_langs[0]) if prefer_langs else 'en'
            matches_language = raw.get('lang', 'en') == preferred_language
            has_direct_art = direct_image.get('png') or (len(face_images) == 2 and all(face.get('png') for face in face_images))
            if matches_language and layout != 'meld' and has_direct_art:
                faces = [
                    {'url': image['png'], 'previewUrl': image.get('small') or image.get('normal'),
                     'name': raw['name'] + (' back' if index else '')}
                    for index, image in enumerate(printable)
                ]
                reverse = len(faces) == 2
            else:
                with tempfile.TemporaryDirectory(prefix='gui-mtg-') as tmp:
                    front = Path(tmp)/'front'; back = Path(tmp)/'back'; front.mkdir(); back.mkdir()
                    scryfall.fetch_card_art(index, 1, clean_name, card_set, number, layout, all_parts,
                                           card_name, prefer_langs, str(front), str(back))
                    face = next(front.iterdir(), None)
                    if face is None: raise ValueError('No front image was returned')
                    faces = [self.image(face.read_bytes(), raw['name'])]
                    reverse = next(back.iterdir(), None)
                    if reverse: faces.append(self.image(reverse.read_bytes(), raw['name']+' back'))
            card = dict(raw, set=card_set, collector_number=str(number))
            cards.append({'id': card.get('id') or f'{card_set}:{number}', 'name': card['name'],
                          'setCode': card_set.upper(), 'number': str(number), 'faces': faces,
                          'paired': bool(reverse), 'rawCard': card, 'printsUrl': card.get('prints_search_uri'),
                          'token': bool(cards), 'parentId': row['id'] if cards else None})
        fetch_args = (1, row['qty'], row['setCode'], row['number'], options['ignore_set_and_collector_number'],
                      row['name'], options['prefer_older_sets'], options['prefer_set'], options['ignore_set'],
                      options['prefer_showcase'], options['prefer_extra_art'], options['prefer_ub'], options['ignore_ub'],
                      [ScryfallLanguage(lang) for lang in options['prefer_lang']] or None,
                      options['tokens'], '', '')
        scryfall.fetch_card(*fetch_args, art_handler=art, card_data=card_data)
        return cards[:1], cards[1:]

    def resolve(self, row, options, card_data=None):
        # A back or related-token failure must roll back this row only.
        pending = []
        self._local.pending_images = pending
        try:
            return self._resolve(row, options, card_data)
        except Exception:
            for path in pending:
                path.unlink(missing_ok=True)
            raise
        finally:
            self._local.pending_images = None

    def import_game(self, request, on_progress=None):
        fmt = request.get('format', 'default')
        if fmt not in deck_formats.TEXT_FORMATS and fmt not in [item['id'] for item in FORMATS]:
            raise ValueError('Unsupported MTG format')
        options = validate_options(request.get('options'))
        source = request.get('input') or {}
        text = source.get('value')
        if source.get('kind') == 'file':
            path = Path(text)
            if not path.is_file() or path.stat().st_size > 2_000_000: raise ValueError('Choose a deck file smaller than 2 MB')
            text = path.read_text(encoding='utf-8-sig')
        if not isinstance(text, str) or len(text) > 2_000_000 or not text.strip(): raise ValueError('Enter a deck source')
        key = hashlib.sha256(json.dumps([fmt,text,options],sort_keys=True).encode()).hexdigest()
        if key not in self.jobs or (fmt == 'url' and self.jobs[key]['errors']):
            rows, errors = self.parse(text, fmt, options)
            self.jobs[key] = {'rows': rows, 'errors': errors}
            if len(self.jobs) > 20: self.jobs.pop(next(iter(self.jobs)))
        job = self.jobs[key]; errors=list(job['errors']); tokens={}
        if request.get('parseOnly') is True:
            return {'entries': job['rows'], 'errors': errors, 'warnings': []}
        if on_progress:
            on_progress({'reset': True, 'completed': 0, 'total': len(job['rows']), 'entries': [], 'errors': errors})
        rows = job['rows']
        option_key = json.dumps(options, sort_keys=True, separators=(',', ':'))

        def cache_key(row):
            # Quantity and positional row IDs do not affect printing selection.
            provenance = row.get('provenance')
            if provenance == 'scryfall':
                lookup = scryfall.lookup_descriptor(row, options)
                if lookup and lookup[0] == 'name':
                    lookup = ('name', lookup[1].strip().casefold())
                return (provenance, lookup, option_key)
            return (provenance, row.get('name'), row.get('frontUrl'), row.get('backUrl'),
                    row.get('frontId'), row.get('backId'))

        def alias_key(row):
            descriptor = scryfall.lookup_descriptor(row, options)
            if row.get('provenance') == 'scryfall' and descriptor and descriptor[0] == 'set_collector':
                return ('printing', descriptor[1], descriptor[2], option_key)
            return None

        def cached_for(row):
            selection = cache_key(row)
            cached = self._resolved.get(selection)
            if cached is None:
                alias = alias_key(row)
                alias_selection = self._aliases.get(alias) if alias else None
                cached = self._resolved.get(alias_selection) if alias_selection else None
                if cached is not None and alias_selection is not None:
                    cards = cached[0]
                    if not cards or (cards[0].get('setCode', '').lower(), str(cards[0].get('number', ''))) != (alias[1], alias[2]):
                        cached = None
            if cached is not None and any(not (self.root / (face['cacheId'] + '.png')).is_file()
                                          for card in cached[0] + cached[1]
                                          for face in card.get('faces', []) if face.get('cacheId')):
                return None
            return cached

        def resolve_cached(row, metadata_future=None):
            selection = cache_key(row)
            with self._lock:
                cached = cached_for(row)
                if cached is not None:
                    selected_key = selection if selection in self._resolved else self._aliases.get(alias_key(row))
                    if selected_key in self._resolved:
                        self._resolved.move_to_end(selected_key)
                    return cached
                future = self._inflight.get(selection)
                if future is None:
                    future = Future()
                    self._inflight[selection] = future
                    owner = True
                else:
                    owner = False
            if not owner:
                return future.result()
            try:
                card_data = None
                if metadata_future is not None and row.get('provenance') == 'scryfall':
                    metadata = metadata_future.result()
                    descriptor = scryfall.lookup_descriptor(row, options)
                    card_data = metadata.get(descriptor) if metadata and descriptor else None
                value = (self.resolve(row, options, card_data) if card_data is not None
                         else self.resolve(row, options))
                with self._lock:
                    self._resolved[selection] = value
                    self._resolved.move_to_end(selection)
                    for card in value[0] + value[1]:
                        for face in card.get('faces', []):
                            if face.get('cacheId'):
                                self._local_faces[face['cacheId']] = face
                    for card in value[0]:
                        alias = ('printing', card.get('setCode', '').lower(), str(card.get('number', '')), option_key)
                        if card.get('setCode') and card.get('number') and row.get('provenance') == 'scryfall':
                            self._aliases[alias] = selection
                    while len(self._resolved) > self.MAX_RESOLVED:
                        evicted, _ = self._resolved.popitem(last=False)
                        for alias, alias_selection in list(self._aliases.items()):
                            if alias_selection == evicted:
                                del self._aliases[alias]
                    future.set_result(value)
                return value
            except Exception as exc:
                with self._lock:
                    future.set_exception(exc)
                raise
            finally:
                with self._lock:
                    self._inflight.pop(selection, None)

        resolved_rows = [None] * len(rows)
        futures = {}
        batch_rows = {'set_collector': {}, 'name': {}}
        ready_indices = []
        batch_indices = []
        with self._lock:
            for i, row in enumerate(rows):
                lookup = scryfall.lookup_descriptor(row, options)
                if row.get('provenance') != 'scryfall' or not lookup or cached_for(row) is not None:
                    ready_indices.append(i)
                    continue
                batch_rows[lookup[0]].setdefault(lookup, (i, row))
                batch_indices.append(i)

        with ThreadPoolExecutor(max_workers=1, thread_name_prefix='mtg-metadata') as metadata_pool, \
             ThreadPoolExecutor(max_workers=self.MAX_WORKERS, thread_name_prefix='mtg-card') as pool:
            metadata_futures = {}
            batches = []
            for group in batch_rows.values():
                items = list(group.items())
                for offset in range(0, len(items), self.METADATA_BATCH_SIZE):
                    batches.append(items[offset:offset + self.METADATA_BATCH_SIZE])
            batches.sort(key=lambda batch: batch[0][1][0])
            for order, batch in enumerate(batches):
                future = metadata_pool.submit(scryfall.batch_card_metadata, [row for _, (_, row) in batch], options)
                for lookup, _ in batch:
                    metadata_futures[lookup] = (order, future)

            def row_batch(i):
                lookup = scryfall.lookup_descriptor(rows[i], options)
                return metadata_futures[lookup][0]

            for i in ready_indices + sorted(batch_indices, key=row_batch):
                row = rows[i]
                lookup = scryfall.lookup_descriptor(row, options) if row.get('provenance') == 'scryfall' else None
                _, metadata = metadata_futures.get(lookup, (None, None))
                futures[pool.submit(resolve_cached, row, metadata)] = i
            completed = 0
            for future in as_completed(futures):
                i = futures[future]
                row = rows[i]
                try:
                    resolved_rows[i] = (future.result(), None)
                except Exception as exc:
                    resolved_rows[i] = (None, str(exc))
                completed += 1
                if on_progress:
                    cards_result, error = resolved_rows[i]
                    emitted = ([dict(row, printing=card) for card in cards_result[0]]
                               if cards_result else [dict(row, error=error)])
                    on_progress({'completed': completed, 'total': len(rows), 'rowIndex': i, 'entries': emitted})

        entries = []
        for row, (result, error) in zip(rows, resolved_rows):
            if result is None:
                entries.append(dict(row, error=error))
                continue
            cards, related = result
            for card in cards:
                entries.append(dict(row, printing=card))
            for token in related:
                identity = token['id']
                if identity not in tokens:
                    tokens[identity] = dict(id='token-'+identity, name=token['name'], qty=0,
                                            printing=token, token=True, parentId=row['id'])
                tokens[identity]['qty'] += row['qty']
        explicit_tokens = {entry['printing']['id'] for entry in entries if entry.get('printing') and
                           entry['printing'].get('rawCard', {}).get('layout') in ('token', 'double_faced_token', 'emblem')}
        entries.extend(token for token in tokens.values() if token['printing']['id'] not in explicit_tokens)
        return {'entries':entries,'errors':errors,'warnings':[], 'status':'partial' if errors or any(not e.get('printing') for e in entries) else 'success'}
