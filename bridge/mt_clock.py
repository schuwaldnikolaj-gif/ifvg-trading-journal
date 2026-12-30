"""Broker wall-clock encoded as UTC, optional correction in minutes."""
def offset(minutes):
    if type(minutes) is not int or not -720 <= minutes <= 840:
        raise ValueError('MT5-Zeitkorrektur prüfen.')
    return minutes * 60
