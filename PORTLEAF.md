# Portleaf Seal

[한국어 체험판](docs/seal.html) · [English](docs/seal.html?lang=en) · [Gno source](seal/) · [Test data](examples/seal/)

A reviewer can check whether a file, recipient and amount match the terms committed to a RevealCheck poll. A designated wallet can use one demo LEAF to record that review after the poll closes. The vote is advisory. A review does not authorize a transfer or establish payment.

## 한국어로 체험하기

1. `docs/seal.html`을 브라우저에서 연다. 설치나 계정이 필요 없다. 초안을 선택하면 발급 버튼이 잠긴다. 최종본을 선택하고 금액만 바꿔도 발급되지 않는다.
2. 원래 조건으로 복원하고 연습 기록을 발급한다. 팀 A의 잔액은 4개에서 3개로, 전체 잔량은 10개에서 9개로 줄어든다. 같은 요청의 발급 버튼은 다시 누를 수 없다.
3. **기록 저장**과 **최종본 저장**으로 파일 두 개를 내려받는다. **기록 검증**에서 TXT 기록과 최종본을 연다. 수취 주소와 금액은 아래 연습값으로 확인하거나 [연습용 Portleaf 영수증](examples/seal/practice-portleaf.json)을 선택한다.
4. 최종본 대신 [초안](examples/seal/handbook-v1.txt)을 선택한다. 파일 지문이 달라진다. 모든 파일은 기기에서만 읽는다. 로컬 파일은 누구나 편집할 수 있으므로 실제 결제나 발급의 증거로 쓸 수 없다.

| 항목 | 연습값 |
|---|---|
| 검토 문서 | [handbook-v2.txt](examples/seal/handbook-v2.txt) |
| 수취 주소 | `g1f4v282mwyhu29afke4vq5r2xzcm6z3ftnugcnv` |
| 금액 | 3.5 GNOT (3500000 ugnot) |
| 요청자 | `g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr` |
| 발급 담당자 | `g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5` |

**안건 만들기**에서 Local · dev를 선택하면 Portleaf 개발용 영수증과 대조할 수 있다. 이미 만들어진 영수증에서 문서와 조건을 재확인하는 기능이다. 해당 영수증의 원래 결제나 이전 투표를 소급 인증하지 않는다.

## What runs where

| Surface | Behavior |
|---|---|
| Practice | A local simulation with three teams and an advisory tally. Refreshing resets it. Export a ps1 text record and document, then compare in a different browser. No wallet or network. |
| New request | Hash a document locally, choose a Gno owner, issuer and recipient, amount and deadline. Generates a random 128-bit request ID and unsigned instructions for dev or Onyx. The browser never signs. |
| Local file | Read a single ps1 text record or a Portleaf dev receipt JSON. An optional second Portleaf receipt can provide comparison terms for a dev Seal. Payment is always unverified. |
| Read chain | Send only public owner and ID to the chosen network, then read the poll number on the same network. Requires both realms to be active. Two Onyx providers must agree. Mainnet has one provider. The UI drops live results within a minute. RPC replies are observations, not consensus proofs. |
| Gno | The separate Seal module imports the original RevealCheck v1 realm. It binds a poll during voting and checks it again on issuance. The browser-generated draft alone changes nothing. |

The Portleaf application is external. This checkout adds a compatible importer to RevealCheck and does not modify the external application. Supported receipts use the public development export format with a versioned attachment and a recomputable `portleaf/request/v1` reference. Match either the actual attached bytes or a `portleaf.sha256.v1` fingerprint. Compare the reference with the original request independently. A reference is not a signature. A sealed attachment may require the original encrypted bytes. The document size limit is 32 MiB. Receipt files are limited to 64 KiB. Never submit wallet keys or private voting backups here.

## Realm contract

This source does not imply a public deployment. The two module paths in `realm/gnomod.toml` and `seal/gnomod.toml` must be available on **the same chain**. The new realm requires the Gno v1.8.1 examples' GRC20 library and its dependencies. The recorded deployment address is the existing RevealCheck namespace. No key material is included.

1. The GRC20 private ledger starts with 10 indivisible demo units held by the namespace address. `Transfer(to, amount)` accepts a positive integer and a different valid wallet. No public mint, approvals, exchange registration, market value, buybacks or settlement. This is a deliberately restricted GRC20-backed credit ledger, not a general-purpose exchange token.
2. Create a RevealCheck poll named `PL <digest>` with the exact generated lowercase digest. Each voting and reveal period is 60–604800 seconds. The issue deadline must be after both windows.
3. While voting is open, the request owner calls `Open(id, issuer, fileHash, payee, amount, expires, poll)`. ID is 32 lowercase hex digits. Amount is a positive integer in ugnot. Deadline is Unix seconds. Chain, modules, owner, ID and declared terms are committed to the title. The poll ID is assigned after title generation, then pinned by Open. Another owner cannot preempt that request.
4. Use ordinary RevealCheck Commit and Reveal. The issuer can call `Issue(owner, id, fileHash, payee, amount)` only on a closed poll with at least one disclosed vote, matching terms, a remaining credit and an unexpired request. A no vote still counts as a review. A successful call burns one unit and records the issue time atomically. Never attach coins. Network gas and storage costs are separate.
5. Use `:receipt/OWNER/ID` to recover the record after a lost response. `:balance/ADDRESS` returns a decimal balance. Replaying issuance cannot burn again for that owner and ID. A new ID is a new request.

The hash uses UTF-8 with literal pipe separators, canonical decimal integers and lowercase hexadecimal SHA-256. The file hash covers exact bytes, including line endings.

```text
portleaf/v1|chain|sealRealm|voteRealm|owner|id|issuer|fileHash|payee|ugnot|amount|expires
ps1|chain|sealRealm|voteRealm|owner|id|issuer|fileHash|payee|ugnot|amount|expires|poll|digest|issuedAt
```

An unissued request uses issuedAt = 0. The poll number and issue timestamp in a downloaded line are outside the pre-vote digest. Only a separate chain read can corroborate them. The chain verifies a declared hash and the issuer's wallet, not physical possession, identity, membership, file quality or payment. The voter count is per wallet. The poll parser depends on the exact RevealCheck v1 Render format and rejects unexpected formats. Only the original file hash belongs in a Seal request, even when comparing a Portleaf fingerprint wrapper.

## Local verification

Use Node 22+, Gno v1.8.1 on PATH and GNOROOT pointing to the matching unmodified Gno tree. The checked-in HTML can also be opened directly without the build tools.

```sh
npm ci --ignore-scripts
npm run build
npm test
(cd realm && gno fmt -diff . && gno lint . && gno test -v .)
sh scripts/check-seal.sh
npm start
```

The test script assembles a temporary workspace so Gno resolves both local modules and the pinned libraries together. `TestSeal` exercises the credit transfer, real RevealCheck calls and one-time burn with simulated wallet contexts. No funded key is required. Browser tests use Playwright and Chrome as in [the browser guide](tests/browser/README.md). Run `node --test tests/browser/seal.cjs` with that environment.

To inspect both modules on an isolated development node from this checkout, start the following command with an empty temporary key directory. Use Ctrl+C to stop the server. This is a read-only exercise and does not supply the initial holder's signing key.

```sh
keys=$(mktemp -d)
lib="$GNOROOT/examples/gno.land/p/nt"
gnodev local -home "$keys" -no-watch -unsafe-api=false -empty-blocks \
  -node-rpc-listener 127.0.0.1:29631 -web-listener 127.0.0.1:8888 \
  -extra-root "$lib/avl/v0" -extra-root "$lib/cford32/v0" \
  -extra-root "$lib/seqid/v0" -extra-root "$lib/ufmt/v0" \
  -extra-root "$lib/grc20/v0" -extra-root ./realm -extra-root ./seal
```

Open the [local Seal page](http://127.0.0.1:8888/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/portleaf/v1) while gnodev is running. Production RPC queries from the verifier never fall back to this local node.
