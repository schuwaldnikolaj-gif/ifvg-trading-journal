"""Local read-only feed. Start with flat positions and complete history."""
import csv, json, os, time, re
from collections import defaultdict, deque
from datetime import datetime, timezone
from decimal import Decimal as D
from pathlib import Path
from urllib.request import Request, urlopen


def closed(rows, platform):
    books = defaultdict(deque)
    seen = set()
    for account, market, uid, stamp, size, price, point, cost, *meta in sorted(rows, key=lambda x:x[3]):
        key = (account, market, uid)
        if key in seen:
            continue
        seen.add(key)
        book = books[account, market, tuple(meta[:1])]
        size, price, point, cost = map(lambda v: D(str(v)), (size, price, point, cost))
        fee = cost / abs(size)
        initial = abs(size)
        while book and size * book[0][0] < 0:
            lot = book[0]
            qty = min(abs(size), abs(lot[0]))
            sign = 1 if lot[0] > 0 else -1
            fees = (fee + lot[3]) * qty
            profit = (price-lot[1])*sign*qty*point
            if meta:
                profit = D(meta[1])*qty/initial
            row = [account, market, 'LONG' if sign>0 else 'SHORT', qty, lot[1], price,
                   lot[2], stamp, profit-fees, fees, platform+':'+lot[4]+':'+uid]
            yield dict(source_key=json.dumps([platform,account,market,lot[4],uid]),trade=[format(v,'f') if isinstance(v,D) else str(v) for v in row])
            size += sign*qty
            lot[0] -= sign*qty
            if not lot[0]:
                book.popleft()
        if size:
            book.append([size,price,stamp,fee,uid])


def mt_rows():
    import MetaTrader5 as mt
    if not mt.initialize():
        raise RuntimeError('MT5 offline')
    try:
        info = mt.account_info()
        name = f'MT5:{info.server}:{info.login}'
        if name != os.environ['IFVG_MT5']:
            raise ValueError('MT5 account mismatch')
        deals = mt.history_deals_get(datetime(1970,1,1,tzinfo=timezone.utc),datetime.now(timezone.utc))
        if deals is None or mt.account_info().login != info.login:
            raise RuntimeError('MT5 history unavailable')
        for d in deals:
            if d.type in (mt.DEAL_TYPE_BUY,mt.DEAL_TYPE_SELL):
                stamp = datetime.fromtimestamp(d.time_msc/1000,timezone.utc).strftime('%Y-%m-%d %H:%M:%S.%f')
                yield [name,d.symbol,str(d.ticket),stamp,d.volume if d.type==mt.DEAL_TYPE_BUY else -d.volume,
                       d.price,1,str(-D(str(d.commission))-D(str(d.fee))),d.position_id,str(D(str(d.profit))+D(str(d.swap)))]
    finally:
        mt.shutdown()


def poll():
    path = Path(os.environ['LOCALAPPDATA'])/'IFVG'/'fills.csv'
    if path.exists() and os.getenv('IFVG_ACCOUNTS'):
        with path.open(encoding='utf-8-sig',newline='') as f:
            yield from closed([r for r in csv.reader(f) if r[0] in os.environ['IFVG_ACCOUNTS'].split(';')], 'NT8')
    if os.getenv('IFVG_MT5'):
        yield from closed(list(mt_rows()), 'MT5')


def run():
    url = os.environ['IFVG_URL']
    if not re.fullmatch(r'https://[a-z0-9]+\.supabase\.co',url):
        raise ValueError('Project URL')
    sent = set()
    while True:
        try:
            batch = [r for r in poll() if r['source_key'] not in sent]
            for i in range(0,len(batch),200):
                part = batch[i:i+200]
                headers = {'apikey':os.environ['IFVG_PUBLIC_KEY'],'Authorization':'Bearer '+os.environ['IFVG_JWT'],
                           'Content-Type':'application/json','Prefer':'resolution=ignore-duplicates,return=minimal'}
                with urlopen(Request(url+'/rest/v1/ifvg_inbox',json.dumps(part).encode(),headers),timeout=15):
                    sent.update(r['source_key'] for r in part)
        except Exception as exc:
            print('Sync paused',type(exc).__name__,getattr(exc,'code',''))
        time.sleep(60)


if __name__ == '__main__':
    run()
