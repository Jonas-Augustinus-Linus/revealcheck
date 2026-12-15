import test from 'node:test'
import assert from 'node:assert/strict'
import {settle, repurchase, retire, setPolicy} from '../docs/seal-reserve.js'

test('Gno reserve example: use, purchase and retirement are distinct and reversible',()=>{
  const open=settle([4,2,0],4_000_000)
  assert.deepEqual(open,{balances:[0,1,3],used:6,proceeds:6_000_000,cost:4_000_000,
    reserve:500_000,held:0,burned:0,spent:0,payout:0,policy:'buy'})
  const purchased=repurchase(open,1,250_000)
  assert.equal(purchased.held,1)
  assert.equal(purchased.burned,0)
  assert.equal(purchased.reserve,250_000)
  assert.equal(open.balances[1],1)
  const burned=retire(purchased)
  assert.equal(burned.proceeds,open.proceeds)
  assert.equal(burned.burned,1)
  assert.equal(burned.held,0)
  assert.equal(purchased.held,1)
  assert.throws(()=>retire(burned))
  assert.throws(()=>repurchase(burned,1,1))
  assert.throws(()=>repurchase(burned,2,250001))
})

test('allocation and integer conservation for every possible usage split',()=>{
  for(let a=0;a<=4;a++)for(let b=0;b<=3;b++)for(let c=0;c<=3;c++){
    let s=settle([a,b,c],1)
    const cap=Math.floor(Math.max(0,s.proceeds-1)/4)
    const total=()=>s.balances.reduce((x,y)=>x+y,0)+s.used+s.held+s.burned
    assert.equal(s.reserve,cap)
    assert.equal(total(),10)
    while(s.reserve && s.balances.some(n=>n)){
      s=repurchase(s,s.balances.findIndex(n=>n),1)
      assert.equal(total(),10)
      s=retire(s)
      assert.equal(total(),10)
      assert.equal(s.spent+s.reserve,cap)
    }
  }
})

test('no spending on losses, excessive amounts, invalid inputs or unbacked balances',()=>{
  for(const bad of [-1,0.1,NaN,Infinity,'1',2**53]) {
    assert.throws(()=>settle([0,0,1],bad))
    assert.throws(()=>settle([0,0,1],0,bad))
    assert.throws(()=>settle([bad,0,1],0))
    assert.throws(()=>repurchase(settle([2,0,0],0),0,bad))
  }
  for(const bad of [[0,0],[5,0,0],[,0,0],[3,4,3]])assert.throws(()=>settle(bad,0))
  const loss=settle([1,0,0],2_000_000)
  assert.equal(loss.reserve,0)
  assert.throws(()=>repurchase(loss,0,1))
  assert.throws(()=>repurchase(settle([2,0,0],0),0,0))
})

test('reviewer payout is a distinct expense before the reserve, bounded to safe integer totals',()=>{
  const units=[4,2,0]
  const paid=settle(units,4_000_000,1_000_000)
  assert.equal(paid.proceeds,6_000_000)
  assert.equal(paid.cost,4_000_000)
  assert.equal(paid.payout,1_000_000)
  assert.equal(paid.reserve,250_000)
  assert.equal(settle(units,4_000_000,1_000_001).reserve,249_999)
  assert.equal(settle(units,4_000_000,2_000_000).reserve,0)
  assert.equal(settle(units,1,Number.MAX_SAFE_INTEGER-1).reserve,0)
  assert.throws(()=>settle(units,1,Number.MAX_SAFE_INTEGER))
  assert.throws(()=>settle(units,Number.MAX_SAFE_INTEGER,1))
})

test('holding keeps the reserve intact and policy changes never buy or burn automatically',()=>{
  const held=settle([4,2,0],4_000_000,1_000_000,'hold')
  assert.equal(held.reserve,250_000)
  assert.throws(()=>repurchase(held,1,1))
  assert.throws(()=>setPolicy(held,'auto'))
  assert.throws(()=>settle([0,0,0],0,0,'auto'))
  const bought=repurchase(setPolicy(held,'buy'),1,125_000)
  const paused=setPolicy(bought,'hold')
  assert.equal(held.policy,'hold')
  assert.equal(bought.policy,'buy')
  assert.deepEqual(paused,{...bought,policy:'hold'})
  assert.throws(()=>repurchase(paused,2,1))
  assert.equal(paused.held,1)
  assert.equal(paused.burned,0)
  assert.equal(paused.payout,1_000_000)
  assert.equal(paused.reserve,125_000)
  assert.equal(retire(paused).burned,1)
})
