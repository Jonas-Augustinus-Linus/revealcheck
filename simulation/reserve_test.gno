package simulation

import "testing"

// A single hypothetical cycle. All amounts are integer micro-GNOT. Only
// usage recognizes prepaid proceeds. Repurchases cannot feed that number.
const price int64 = 1000000
const maxInt int64 = 9223372036854775807

type cycle struct {
	team                                     [3]int64
	used, costs, payout, spent, held, burned int64
	closed, paused                           bool
}

func prepaid() cycle {
	return cycle{team: [3]int64{4, 3, 3}}
}

func (c cycle) available(team int, units int64) bool {
	return team >= 0 && team < len(c.team) && units > 0 && units <= c.team[team]
}

func (c *cycle) consume(team int, units int64) bool {
	if c.closed || !c.available(team, units) {
		return false
	}
	c.team[team] -= units
	c.used += units
	return true
}

// Freeze usage and costs once, before any buyback can consume reserves.
func (c *cycle) settle(costs int64) bool {
	return c.settleWithPayout(costs, 0)
}

func (c *cycle) settleWithPayout(costs, payout int64) bool {
	if c.closed || costs < 0 || payout < 0 || payout > maxInt-costs {
		return false
	}
	c.costs, c.payout = costs, payout
	c.closed = true
	return true
}

func (c cycle) reserve() int64 {
	gross := c.used * price // at most 10 prepaid units
	expenses := c.costs + c.payout
	if !c.closed || gross <= expenses {
		return 0
	}
	return (gross-expenses)/4 - c.spent
}

func (c *cycle) buy(team int, units, quote int64) bool {
	// Check by division before multiplying untrusted quantities.
	if c.paused || !c.available(team, units) || quote <= 0 || units > c.reserve()/quote {
		return false
	}
	c.spent += units * quote
	c.team[team] -= units
	c.held += units
	return true
}

func (c *cycle) burn(units int64) bool {
	if units <= 0 || units > c.held {
		return false
	}
	c.held -= units
	c.burned += units
	return true
}

func TestReserveCycle(t *testing.T) {
	c := prepaid()
	if !c.consume(0, 4) || !c.consume(1, 2) || !c.settle(4000000) || c.reserve() != 500000 {
		t.Fatal("expected 6 used, 4 unused and 500000 reserved")
	}
	t.Logf("Used %d LEAF, service proceeds %d, costs %d, reserve %d micro-GNOT", c.used, c.used*price, c.costs, c.reserve())
	if !c.buy(1, 1, 250000) || c.held != 1 || c.burned != 0 || c.reserve() != 250000 {
		t.Fatal("one repurchased unit must remain in treasury")
	}
	t.Logf("Spent %d, remaining reserve %d, held %d LEAF", c.spent, c.reserve(), c.held)
	if !c.burn(1) || c.held != 0 || c.burned != 1 || c.used != 6 || c.reserve() != 250000 || c.team != [3]int64{0, 0, 3} {
		t.Fatal("separate burn changed service proceeds or outstanding claims")
	}
	t.Logf("Service burns %d, treasury burns %d, outstanding %d LEAF", c.used, c.burned, 10-c.used-c.burned)
}

func TestBoundsAndConservation(t *testing.T) {
	c := prepaid()
	if c.consume(-1, 1) || c.consume(3, 1) || c.consume(0, 0) || c.consume(1, -1) || c.consume(1, 4) || c.settle(-1) || c.buy(0, 1, 1) || c.burn(1) || c != prepaid() {
		t.Fatal("invalid pre-settlement action")
	}
	if !c.consume(0, 1) || !c.settle(1) || c.reserve() != 249999 {
		t.Fatal("fractional micro-GNOT must round down")
	}
	before := c
	if c.settle(0) || c.consume(0, 1) || c.buy(0, 0, 1) || c.buy(0, 1, -1) || c.buy(0, 1, 0) || c.buy(0, 1, 250000) || c.buy(0, 3, maxInt) || c.buy(1, 4, 1) || c.buy(0, maxInt, 1) || c != before {
		t.Fatal("invalid purchase or duplicate settlement changed state")
	}
	if !c.buy(0, 3, 83333) || c.reserve() != 0 || c.buy(1, 1, 1) || c.burn(-1) || c.burn(4) || !c.burn(2) || !c.burn(1) || c.burn(1) {
		t.Fatal("overspending or double burn")
	}
	if c.team[0]+c.team[1]+c.team[2]+c.held+c.used+c.burned != 10 || c.used != 1 || c.spent != 249999 {
		t.Fatal("unexpected unit or cash movement")
	}
	for _, cost := range []int64{price, price + 1, maxInt} {
		loss := prepaid()
		if !loss.consume(0, 1) || !loss.settle(cost) || loss.reserve() != 0 || loss.buy(0, 1, 1) {
			t.Fatal("no margin must mean no buybacks")
		}
	}
}

func TestReviewerPayAndReservePolicy(t *testing.T) {
	c := prepaid()
	c.paused = true
	if !c.consume(0, 4) || !c.consume(1, 2) || !c.settleWithPayout(4000000, 1000000) {
		t.Fatal("could not settle with reviewer pay")
	}
	before := c
	if c.reserve() != 250000 || c.costs != 4000000 || c.payout != 1000000 || c.buy(1, 1, 1) || c != before {
		t.Fatal("paused buyback or wrong reserve")
	}
	c.paused = false
	if !c.buy(1, 1, 125000) || c.held != 1 || c.burned != 0 || c.reserve() != 125000 {
		t.Fatal("purchase must not burn automatically")
	}
	c.paused = true
	if c.buy(2, 1, 1) || !c.burn(1) || c.reserve() != 125000 || c.payout != 1000000 {
		t.Fatal("a buyback pause should not change pay or prevent separate retirement")
	}
}

func TestExpenseBounds(t *testing.T) {
	c := prepaid()
	if c.settleWithPayout(1, -1) || c.settleWithPayout(maxInt, 1) || c.settleWithPayout(1, maxInt) || c != prepaid() {
		t.Fatal("invalid or overflowing expenses accepted")
	}
	if !c.consume(0, 1) || !c.settleWithPayout(1, maxInt-1) || c.reserve() != 0 {
		t.Fatal("expenses at the integer limit should leave no reserve")
	}
}
