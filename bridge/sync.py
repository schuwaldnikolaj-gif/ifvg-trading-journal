"""Local read-only feed. Start with flat positions and complete history."""
import csv, json, os, time, re
from collections import defaultdict, deque
from datetime import datetime, timezone
from decimal import Decimal as D
from pathlib import Path
from urllib.request import Request, build_opener, HTTPRedirectHandler


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


urlopen = build_opener(NoRedirect).open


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


def connected(folder):
    status = folder/'connected.txt'
    if not status.exists() or time.time()-status.stat().st_mtime > 90:
        return []
    names = status.read_text(encoding='utf-8-sig').splitlines()
    allowed = os.getenv('IFVG_ACCOUNTS')
    if allowed:
        return [name for name in names if name in allowed.split(';')]
    if len(set(names)) == 2 and all(n.upper().startswith('FNFT') for n in names):
        return names
    return []


def poll(folder, names, include_mt=True):
    path = folder/'fills.csv'
    if path.exists() and names:
        with path.open(encoding='utf-8-sig',newline='') as f:
            rows = [r for r in csv.reader(f,strict=True) if r and r[0] in names]
            yield from closed(rows, 'NT8')
    if include_mt and os.getenv('IFVG_MT5'):
        yield from closed(list(mt_rows()), 'MT5')


class Client:
    def __init__(self, url, key):
        if not re.fullmatch(r'https://[a-z0-9]+\.supabase\.co',url):
            raise ValueError('Project URL')
        self.url, self.key = url, key
        self.token = os.getenv('IFVG_JWT')
        self.refresh = None
        self.expires = 0

    def post(self, path, body, auth=False):
        headers = {'apikey':self.key, 'Content-Type':'application/json'}
        if not auth:
            if self.refresh and time.time() >= self.expires:
                self.login('refresh_token', {'refresh_token':self.refresh})
            headers['Authorization'] = 'Bearer '+self.token
            headers['Prefer'] = 'resolution=ignore-duplicates,return=minimal'
        req = Request(self.url+path,json.dumps(body).encode(),headers)
        with urlopen(req,timeout=15) as result:
            if auth:
                return json.load(result)

    def login(self, grant, fields):
        session = self.post('/auth/v1/token?grant_type='+grant,fields,True)
        self.token = session['access_token']
        self.refresh = session['refresh_token']
        self.expires = time.time()+session['expires_in']-90


def cycle(client, folder, sent):
    names = connected(folder)
    batch = [r for r in poll(folder,names) if r['source_key'] not in sent]
    for i in range(0,len(batch),200):
        part = batch[i:i+200]
        client.post('/rest/v1/ifvg_inbox',part)
        sent.update(r['source_key'] for r in part)
    client.post('/rest/v1/rpc/ifvg_ping',{'connected':names})
    return len(names),len(batch)


def run():
    from getpass import getpass
    folder = Path(os.environ['LOCALAPPDATA'])/'IFVG'
    client = Client(os.environ['IFVG_URL'],os.environ['IFVG_PUBLIC_KEY'])
    if not client.token:
        client.login('password',{'email':input('Journal E-Mail: ').strip(),
                                 'password':getpass('Journal-Passwort: ')})
    sent = set()
    while True:
        try:
            print('NT-Konten / gesendete Paare:',cycle(client,folder,sent))
        except Exception as exc:
            print('Sync pausiert',type(exc).__name__,getattr(exc,'code',''))
        time.sleep(60)


if __name__ == '__main__':
    run()
