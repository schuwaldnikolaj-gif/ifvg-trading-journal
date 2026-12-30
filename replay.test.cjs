const assert=require('node:assert/strict')
const {parse,review}=require('./replay')
assert.deepEqual(parse('MNQ1! 04.03.2026\nORH: 21.112,25\nORL 20990.75\nBias: Short\nMAE 0,7 R\nNetto-R: -1'),{
  market:'MNQ',date:'2026-03-04',high:'21112.25',low:'20990.75',bias:'Short',mae:'0.7',r:'-1'
})
assert.deepEqual(parse('NQ ES Entry 22 Entry 24 31.02.2026 TP 15% SL 20 ticks MFE 30'),{})
assert.deepEqual(parse('SL 1.500 Target 5 R 7234.5 Long 2:1 16:00'),{})
assert.deepEqual(parse('Exit: 20,100.25 Entry: 20120 MESZ26'),{exit:'20100.25',entry:'20120',market:'MES'})
assert.match(review([{trade:'draft',r:15},{trade:'done',r:-1.25}]),/-1.25 R/)
assert.deepEqual(parse('XAUUSD.pro,M15 2026.03.02 10:00'),{market:'XAUUSD',date:'2026-03-02'})
