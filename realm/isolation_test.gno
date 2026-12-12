package revealcheck

import (
	"strconv"
	"testing"
	"time"
)

func TestMainnetOpening(cur realm, t *testing.T) {
	// Same independently computed vector as the browser verifier test.
	if seal("gnoland-1", path, 17, alice, "no", a) != "cdad2db355d6de294a051954fb267bb9840674248ec2c36c62746e37f081cf5d" {
		t.Fatal("mainnet commitment mismatch")
	}
	mainnet := func(seconds int64) {
		testing.SetContext(testing.Context{OriginCaller: alice, CurrentRealm: testing.NewUserRealm(alice), ChainID: "gnoland-1", Height: 456, Time: time.Unix(1777777777+seconds, 0)})
	}
	mainnet(0)
	id := Create(cross(cur), "Mainnet simulation", 60, 60)
	h := seal("gnoland-1", path, id, alice, "no", a)
	Commit(cross(cur), id, 0, h)

	// The same committed bytes must fail on Onyx or under a different realm.
	as(alice, 60)
	checkPanic(t, "wrong opening", func() { openVote(alice, path, id, "no", a) })
	mainnet(60)
	checkPanic(t, "wrong opening", func() { openVote(alice, path+"/other", id, "no", a) })
	if polls[id].no != 0 || polls[id].votes[alice].opened {
		t.Fatal("wrong domain changed the vote")
	}
	Reveal(cross(cur), id, "no", a)
	proof := Render("proof/" + strconv.Itoa(id) + "/" + alice.String())
	if proof != "rc1|gnoland-1|"+strconv.Itoa(id)+"|"+alice.String()+"|1|"+h+"|true|reveal|456" || polls[id].no != 1 {
		t.Fatal("mainnet receipt or tally mismatch")
	}
}

func TestIndependentVotes(cur realm, t *testing.T) {
	as(alice, 0)
	id := Create(cross(cur), "First", 60, 60)
	other := Create(cross(cur), "Second", 60, 60)
	hash := seal("onyx-1", path, id, alice, "yes", a)
	Commit(cross(cur), id, 0, hash)
	Commit(cross(cur), other, 0, hash)
	as(bob, 1)
	Commit(cross(cur), id, 0, hash)
	as(bob, 60)
	checkPanic(t, "wrong opening", func() { openVote(bob, path, id, "yes", a) })
	as(alice, 60)
	checkPanic(t, "wrong opening", func() { openVote(alice, path, other, "yes", a) })
	Reveal(cross(cur), id, "yes", a)
	if polls[id].yes != 1 || polls[other].yes != 0 || polls[id].votes[bob].opened || polls[other].votes[alice].opened {
		t.Fatal("opening crossed voter or poll boundaries")
	}
}
