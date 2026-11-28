from types import SimpleNamespace
from unittest.mock import patch

from plugins.mtg import scryfall


def test_batch_card_metadata_chunks_at_scryfall_limit_and_maps_descriptors():
    rows = [
        {'name': f'Card {i}', 'setCode': 'ABC', 'number': str(i)}
        for i in range(76)
    ]
    responses = []

    def request(url, params=None, retry_count=0, json=None):
        responses.append(json)
        cards = [
            {'name': f'Card {i}', 'set': 'abc', 'collector_number': str(i)}
            for i in range((len(responses) - 1) * 75, min(len(responses) * 75, 76))
        ]
        return SimpleNamespace(json=lambda: {'data': cards})

    with patch.object(scryfall, 'request_scryfall', side_effect=request):
        result = scryfall.batch_card_metadata(rows, {})

    assert [len(call['identifiers']) for call in responses] == [75, 1]
    assert len(result) == 76
    assert result[('set_collector', 'abc', '75')]['name'] == 'Card 75'


def test_batch_name_only_accepts_exact_name_match():
    rows = [{'name': 'Lightning Bolt'}, {'name': 'Bolts'}]
    response = {'data': [
        {'name': 'Lightning Bolt', 'set': 'lea', 'collector_number': '161'},
        {'name': 'Bolt', 'set': 'lea', 'collector_number': '162'},
    ]}
    with patch.object(scryfall, 'request_scryfall', return_value=SimpleNamespace(json=lambda: response)):
        result = scryfall.batch_card_metadata(rows)

    assert result == {('name', 'Lightning Bolt'): response['data'][0]}


def test_batch_separates_names_from_exact_printings():
    exact = {'id': 'exact', 'name': 'Bolt', 'set': 'lea', 'collector_number': '1'}
    named = {'id': 'named', 'name': 'Bolt', 'set': 'lea', 'collector_number': '1'}
    calls = []

    def request(url, params=None, retry_count=0, json=None):
        calls.append(json['identifiers'])
        return SimpleNamespace(json=lambda: {'data': [exact if 'set' in json['identifiers'][0] else named]})

    rows = [{'name': 'Bolt', 'setCode': 'lea', 'number': '1'}, {'name': 'Bolt'}]
    with patch.object(scryfall, 'request_scryfall', side_effect=request):
        result = scryfall.batch_card_metadata(rows)

    assert calls == [[{'set': 'lea', 'collector_number': '1'}], [{'name': 'Bolt'}]]
    assert result[('set_collector', 'lea', '1')] == exact
    assert result[('name', 'Bolt')] == named


def test_batch_ignores_input_printings_when_preferences_request_it():
    rows = [{'name': 'Bolt', 'setCode': 'lea', 'number': '1'}]
    options = {'ignore_set_and_collector_number': True}
    response = {'data': [{'name': 'Bolt', 'set': 'm11', 'collector_number': '146'}]}
    with patch.object(scryfall, 'request_scryfall', return_value=SimpleNamespace(json=lambda: response)) as request:
        result = scryfall.batch_card_metadata(rows, options)
    assert request.call_args.kwargs['json'] == {'identifiers': [{'name': 'Bolt'}]}
    assert result == {('name', 'Bolt'): response['data'][0]}


def test_ordinary_calls_do_not_reset_the_slower_search_budget():
    now = [0.0]
    def sleep(seconds):
        now[0] += seconds

    with patch.multiple(scryfall, _next_request_start=0, _next_search_start=0, _api_cooldown_until=0), \
         patch.object(scryfall.time, 'monotonic', side_effect=lambda: now[0]), \
         patch.object(scryfall.time, 'sleep', side_effect=sleep):
        scryfall._pace_api_request('https://api.scryfall.com/cards/named?exact=Bolt')
        scryfall._pace_api_request('https://cards.scryfall.io/small/front.png')
        assert now[0] == 0
        scryfall._pace_api_request('https://api.scryfall.com/cards/m11/146')
        assert now[0] == scryfall._API_MIN_INTERVAL
        scryfall._pace_api_request('https://api.scryfall.com/cards/collection')
        assert now[0] == scryfall._SEARCH_MIN_INTERVAL


def test_batch_does_not_fan_out_after_rate_limit():
    response = SimpleNamespace(status_code=429)
    error = scryfall.requests.exceptions.HTTPError(response=response)
    rows = [{'name': f'Card {i}', 'setCode': 'abc', 'number': str(i)} for i in range(3)]
    with patch.object(scryfall, 'request_scryfall', side_effect=error) as request:
        try:
            scryfall.batch_card_metadata(rows)
        except scryfall.requests.exceptions.HTTPError:
            pass
        else:
            raise AssertionError('expected rate limit to propagate')
    request.assert_called_once()


def test_fetch_card_uses_prefetched_metadata_without_lookup():
    card = {'name': 'Bolt', 'set': 'lea', 'collector_number': '1', 'layout': 'normal'}
    args = (1, 1, 'lea', '1', False, 'Bolt', False, [], [], False, False, False, False, None, False, '', '')
    observed = []
    with patch.object(scryfall, 'request_scryfall', side_effect=AssertionError('unexpected lookup')):
        scryfall.fetch_card(*args, card_data=card, art_handler=lambda metadata, *a, **kw: observed.append(metadata))
    assert observed == [card]
