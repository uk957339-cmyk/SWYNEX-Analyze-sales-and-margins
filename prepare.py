import csv
import json
import re
from collections import Counter
from datetime import date
from decimal import Decimal, InvalidOperation
from pathlib import Path

BASE = Path(__file__).resolve().parent
FIELDS = 'order_id date region category quantity unit_price unit_cost returned'.split()
REGIONS = dict((x.lower(), x) for x in ['East', 'North', 'South', 'West'])
CATEGORIES = dict((x.lower(), x) for x in ['Accessories', 'Electronics', 'Home', 'Office'])


def clean(row):
    row = {field: value.strip() for field, value in row.items()}
    missing = [field for field in FIELDS if not row[field]]
    if missing:
        raise ValueError('Missing ' + ', '.join(missing))
    try:
        day = date.fromisoformat(row['date'])
    except ValueError:
        raise ValueError('Invalid date') from None
    if not re.fullmatch(r'ORD-[0-9]+', row['order_id']):
        raise ValueError('Invalid order_id')
    if row['returned'] not in {'0', '1'}:
        raise ValueError('Invalid returned flag')
    if not row['quantity'].isascii() or not row['quantity'].isdigit() or int(row['quantity']) == 0:
        raise ValueError('Invalid quantity')
    amounts = []
    for field in ['unit_price', 'unit_cost']:
        try:
            amount = Decimal(row[field])
            if not amount.is_finite() or amount < 0 or amount != amount.quantize(Decimal('0.01')):
                raise InvalidOperation
        except InvalidOperation:
            raise ValueError('Invalid ' + field) from None
        amounts.append(amount)
    region = REGIONS.get(row['region'].lower())
    category = CATEGORIES.get(row['category'].lower())
    if not region or not category:
        raise ValueError('Unknown region or category')
    return [row['order_id'], day.isoformat(), day.isoformat()[:7], region, category,
            int(row['quantity']), *amounts, int(row['returned'])]


def metrics(record):
    quantity, price, cost, returned = record[-4:]
    sales = 0 if returned else quantity * price
    expense = 0 if returned else quantity * cost
    return sales, expense, sales - expense


def outcome(row):
    try:
        record = clean(row)
    except ValueError as exc:
        return f'Excluded. {exc}.'
    return 'Sales {:.2f}, cost {:.2f}, profit {:.2f}.'.format(*metrics(record))


def main():
    with (BASE / 'retail-sales-raw.csv').open(newline='', encoding='utf-8-sig') as file:
        reader = csv.DictReader(file)
        if reader.fieldnames != FIELDS:
            raise ValueError('Unexpected input columns')
        raw = list(reader)
    seen = set()
    versions = {}
    for row in raw:
        versions.setdefault(row['order_id'].strip(), set()).add(tuple(row.values()))
    audit, records = [], []
    for line, row in enumerate(raw, 2):
        key = tuple(row.values())
        order = row['order_id'].strip()
        reason = 'Included'
        if key in seen:
            reason = 'Duplicate row'
        elif len(versions[order]) > 1:
            reason = 'Conflicting order ID'
        else:
            try:
                record = clean(row)
                records.append([line, *record])
            except ValueError as exc:
                reason = str(exc)
        seen.add(key)
        audit.append([line, *row.values(), reason])

    sample = dict(zip(FIELDS, ['ORD-9001', '2026-01-15', 'North', 'Home', '2', '100', '60', '0']))
    cases = [
        ('T01', 'Normal input', sample, 'Sales 200.00, cost 120.00, profit 80.00.'),
        ('T02', 'Missing or empty input', sample | {'unit_price': ''}, 'Excluded. Missing unit_price.'),
        ('T03', 'Constraint violation', sample | {'quantity': '-1'}, 'Excluded. Invalid quantity.'),
        ('T04', 'Returned transaction', sample | {'returned': '1'}, 'Sales 0.00, cost 0.00, profit 0.00.'),
    ]
    tests = []
    for test_id, name, row, expected in cases:
        observed = outcome(row)
        evidence = 'Synthetic fixture. ' + ', '.join(f'{key}={value!r}' for key, value in row.items())
        tests.append([test_id, name, expected, observed, 'PASS' if expected == observed else 'FAIL', evidence])

    controls = {}
    for record in records:
        _, _, _, month, region, category, *_ = record
        sales, cost, profit = metrics(record)
        for key in ['Total', month, category, region, f'{month}/{category}', f'{month}/{region}/{category}']:
            values = controls.setdefault(key, [0, 0, 0, 0, 0])
            for i, value in enumerate([1, record[-1], sales, cost, profit]):
                values[i] += value

    with (BASE / 'validation-template.csv').open(newline='', encoding='utf-8-sig') as file:
        headings = next(csv.reader(file))
    with (BASE / 'validation-results.csv').open('w', newline='', encoding='utf-8') as file:
        writer = csv.writer(file)
        writer.writerow(headings)
        writer.writerows(tests)
    data = dict(audit=audit, records=records, tests=tests, controls=controls,
                dispositions=dict(Counter(row[-1] for row in audit)))
    (BASE / 'prepared.json').write_text(json.dumps(data, default=float), encoding='utf-8')
    assert all(test[4] == 'PASS' for test in tests)
    print(data['dispositions'])
    for key in ['Total', *sorted(REGIONS.values()), *sorted(CATEGORIES.values()),
                *sorted(k for k in controls if len(k) == 7)]:
        print(key, *controls[key])


if __name__ == '__main__':
    main()
