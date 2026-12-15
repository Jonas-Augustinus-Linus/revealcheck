package portleaf

import (
	"strconv"
	"strings"
	"time"

	revealcheck "gno.land/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/revealcheck/v1"
)

// RevealCheck v1 exposes its aggregate only as a rendered poll. Reject unknown
// formats. No client-provided tally or cross-network attestation is accepted.
func (r *review) requirePoll(phase string) {
	page := revealcheck.Render("poll/" + strconv.Itoa(r.poll))
	r.checkPoll(page, phase)
}

func (r *review) checkPoll(page, phase string) {
	sections := strings.Split(page, "\n\n")
	if len(sections) != 4 || sections[3] != "" || sections[0] != "### Poll "+strconv.Itoa(r.poll)+" · PL "+r.digest {
		panic("poll binding mismatch")
	}
	counts := strings.Split(sections[1], " · ")
	if len(counts) != 4 || counts[0] != "**"+phase+"**" {
		panic("wrong poll phase")
	}
	sealed := count(counts[1], "sealed")
	yes := count(counts[2], "yes")
	no := count(counts[3], "no")
	if yes > sealed || no > sealed-yes || (phase == "voting" && (yes != 0 || no != 0)) ||
		(phase == "closed" && yes == 0 && no == 0) {
		panic("invalid or empty tally")
	}
	parts := strings.Split(sections[2], " until ")
	if len(parts) != 2 || !strings.HasPrefix(parts[0], "Reveal from ") {
		panic("invalid poll window")
	}
	start := timestamp(strings.TrimPrefix(parts[0], "Reveal from "))
	end := timestamp(parts[1])
	if end-start < 60 || end-start > 604800 {
		panic("invalid poll window")
	}
	if r.expires <= end {
		panic("deadline must follow poll close")
	}
}

func timestamp(s string) int64 {
	t, err := time.Parse(time.RFC3339, s)
	if err != nil || t.UTC().Format(time.RFC3339) != s {
		panic("invalid poll window")
	}
	return t.Unix()
}

func count(text, label string) int {
	fields := strings.Split(text, " ")
	if len(fields) != 2 || fields[1] != label {
		panic("invalid tally")
	}
	n, err := strconv.Atoi(fields[0])
	if err != nil || n < 0 || strconv.Itoa(n) != fields[0] {
		panic("invalid tally")
	}
	return n
}
