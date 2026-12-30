"""Read MT5 history from the logged-in terminal. No trading calls."""
from collections import defaultdict
from datetime import datetime, timezone, timedelta
from mt_clock import offset
from decimal import Decimal
import os
from pathlib import Path
import sys
import threading

from sync import closed

lock = threading.Lock()


def identity(info):
    if not info or not info.server or not info.login:
        raise ValueError('Kein angemeldetes MT5-Konto.')
    return f'MT5:{info.server}:{info.login}'


def snapshot(mt, expected='', minutes=0):
    shift = offset(minutes)
    if not mt.initialize(timeout=12000):
        raise ValueError('MT5 öffnen und Verbindung prüfen.')
    try:
        info = mt.account_info()
        name = identity(info)
        if expected and expected != name:
            raise ValueError('Anderes MT5-Konto aktiv. Import pausiert.')
        if not mt.terminal_info() or not mt.terminal_info().connected:
            raise ValueError('MT5 ist offline.')
        deals = mt.history_deals_get(datetime(1970,1,1,tzinfo=timezone.utc),datetime.now(timezone.utc)+timedelta(hours=15))
        if deals is None or identity(mt.account_info()) != name:
            raise ValueError('Historie fehlt oder Konto gewechselt.')
        groups = defaultdict(list)
        for d in deals:
            if d.type in (mt.DEAL_TYPE_BUY,mt.DEAL_TYPE_SELL):
                groups[d.position_id].append(d)
        rows = []
        skipped = 0
        for position, group in groups.items():
            fills = []
            balance = Decimal(0)
            seen = set()
            for d in sorted(group,key=lambda x:(x.time_msc,x.ticket)):
                if d.ticket in seen:
                    continue
                seen.add(d.ticket)
                volume = Decimal(str(d.volume))
                size = volume if d.type==mt.DEAL_TYPE_BUY else -volume
                opening = d.entry==mt.DEAL_ENTRY_IN
                # A missing entry or reversal would corrupt all subsequent FIFO allocations.
                if (not position or volume<=0 or not d.ticket or
                        (opening and balance*size<0) or
                        (not opening and (d.entry not in (mt.DEAL_ENTRY_OUT,mt.DEAL_ENTRY_OUT_BY)
                         or balance*size>=0 or volume>abs(balance)))):
                    skipped += 1
                    break
                balance += size
                stamp = datetime.fromtimestamp(d.time_msc/1000-shift).strftime('%Y-%m-%d %H:%M:%S.%f')
                fees = -Decimal(str(d.commission))-Decimal(str(d.fee))
                pnl = Decimal(str(d.profit))+Decimal(str(d.swap))
                fills.append([name,d.symbol,str(d.ticket),stamp,size,d.price,1,fees,position,pnl])
            else:
                rows.extend(pair['trade'] for pair in closed(fills,'MT5'))
        return dict(name=name,currency=info.currency,rows=sorted(rows,key=lambda x:x[7],reverse=True),skipped=skipped)
    finally:
        mt.shutdown()


def module():
    path = str(Path(os.environ['LOCALAPPDATA'])/'IFVG-MT5'/'packages')
    if path not in sys.path:
        sys.path.append(path)
    try:
        import MetaTrader5
    except ImportError:
        raise ValueError('Bitte MT5-einrichten.cmd ausführen und Journal neu starten.')
    return MetaTrader5


def read(expected, minutes=0):
    with lock:
        return snapshot(module(),expected,minutes)
