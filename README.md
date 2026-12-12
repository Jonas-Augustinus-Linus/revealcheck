# RevealCheck

[Open the app](https://jonas-augustinus-linus.github.io/revealcheck/?lang=en) · [한국어로 시작하기](https://jonas-augustinus-linus.github.io/revealcheck/?lang=ko) · [Watch the 46-second demo](https://jonas-augustinus-linus.github.io/revealcheck/demo.mp4) · [Tests](https://github.com/Jonas-Augustinus-Linus/revealcheck/actions/workflows/test.yml)

You change a vote. The second backup downloads, then you cancel the signature. On a new computer both files look valid. **Which one still opens the vote?**

RevealCheck compares each backup with the accepted public commitment. When the second signature was cancelled, A still matches. When the second vote landed, B matches. When the public record is unavailable, keep both.

![The local verifier comparing two backup files](examples/preview.png)

## Try it without a wallet

1. Switch between **Update cancelled**, **Vote updated** and **Record unavailable** on the Demo tab. These are simulations.
2. Open **Verify files → Paste hash → Load the example pair**. Click each file to inspect the full SHA-256 comparison. Clear the list to remove the entries.
3. For an independent test, save [vote A](examples/gnodev/vote-A.json) and [vote B](examples/gnodev/vote-B.json) and select both in **Verify files**. The following hashes are from [signed calls on a local gnodev chain](examples/gnodev/receipts.txt).

| Public checkpoint | SHA-256 | Match |
| --- | --- | --- |
| Block 25, revision 1 | `6076f531d1a0a7dbb55f140a8fb40aa76e4801ce01b41003ce082e49129890de` | A |
| Block 27, revision 2 | `3ece67562e5f1cb4846c07eb2a031ca6e9168ce5e61213af860cafba8eb64870` | B |

The local run accepted B at block 85. A stale revision, opening A after replacement and a duplicate opening each failed simulation. All sample secrets are deliberately public. Never use them for a private vote.

## Deployment

| Component | Where to check |
| --- | --- |
| Web | [GitHub Pages](https://jonas-augustinus-linus.github.io/revealcheck/) · English and Korean · no server-side file processing |
| Onyx, `onyx-1` | [Realm](https://onyx.testnets.gno.land/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/revealcheck/v1) · [GPAS status](https://gpas.latest.testnets.gno.land/?path=gno.land/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/revealcheck/v1) |
| Package transaction | Height `1800764` · hash `m/Zh3rG9EosZdCN9AXzUtrYnkiC2Hqn0EVvdm/BnG5o=` |
| Mainnet | No mainnet deployment yet |

The testnet accepted the package on December 12, 2026. Its initial state was `inert`, awaiting an approver. While pending, the realm page can return 404. Open **New ballot → Check Onyx activation** for a fresh registry read. It checks the chain ID and sync status before requesting package metadata at a recent block. Conflicting fresh answers leave the status unconfirmed. Only a live package can accept votes. Demo and manual verification work without a live realm.

```sh
# Read-only check with gnokey
./scripts/status.sh
# Or use the official node
RPC=https://rpc.onyx.testnets.gno.land:443 ./scripts/status.sh
```

### Run a test vote on an active deployment

Use an Onyx test wallet. No coins should be attached to calls. Network fees and storage deposits apply.

1. On Gnoweb, select **Actions → Create**. Use `Extend library hours?` with voting and opening windows of 300 seconds each. Read the poll number from the result. Polls are open to any address. Each window can last from 60 seconds to seven days.
2. In **New ballot**, enter that poll number and your public address. Choose yes or no, then save the private JSON. Verify that the download succeeded. The browser does not sign transactions.
3. On Gnoweb, call **Commit** with the poll number, expected revision `0` and only the 64-character hash. Sign with that same wallet. For a replacement, save another file and use the current revision instead of zero. A conflicting update is rejected.
4. In **Verify files → Read Onyx** enter the poll and voter. Request the commitment, then select the files. Check the phase, revision, block and reveal status. A match only means the hash matches at that checkpoint.
5. During the reveal window, call **Reveal** once with the poll number, `choice` and `salt` from the matching JSON. Revealing publishes both. Never send a candidate opening to a remote node for a trial run. Even failed transactions or simulations can disclose it.

### What is checked

- The [realm](realm/ballot.gno) keeps one current hash per poll and caller. Mutating calls require a direct wallet caller. The tally changes only on a valid, first reveal within the opening window.
- The [public read interface](realm/render.gno) serves `:poll/ID` and `:proof/ID/ADDRESS`. The latter returns `rc1|chain|poll|voter|revision|hash|opened|phase|height`. The label “proof” describes a readable receipt. This is an RPC observation, not an independently verified consensus proof.
- The [browser](docs/core.js) computes the lowercase SHA-256 digest of UTF-8 fields joined by literal pipes. For RevealCheck use `revealcheck/v1|chain|realm|poll|voter|choice|salt`, with canonical decimal poll ID, lowercase yes/no and 32 random bytes encoded as 64 lowercase hex characters.
- Manual comparison also understands [Chapter v1](https://github.com/AGAkodi/Chapter/blob/9732a3d0bcbf68ba0f9da7d32bdf1b22d4e96a10/web/helper.js#L233-L250) TXT and a single [Hushbid v1](https://github.com/hoangthongnguyen06/hushbid/blob/db2706e1af0bb264164de6984c9fc03d26813400/web/index.html#L655-L681) JSON receipt with a saved hash and decimal string lot and bid. Confirm the correct realm, chain and voter separately. For these formats bring your own trusted public hash. No automatic third-party account access.
- No file upload, third-party scripts, analytics, or browser storage. The optional [live read](docs/network.js) sends your entered public poll number and address to Onyx RPC providers. It checks the chain ID, sync state, node time, block height and proof shape. One fresh provider suffices. Conflicting fresh results suppress the verdict. A live result expires after one minute. Nodes can lag or return incorrect data.
- This is a hackathon prototype. It cannot recover a missing salt or guarantee eligibility. A lost vote, a malicious browser extension or a compromised host are outside its protection. Use practice data. Never select seed phrases, private keys or wallet backups.

## Reproduce locally

Use Node 22+, Python 3 and the [Gno v1.8.1 toolchain](https://github.com/gnolang/gno/releases/tag/v1.8.1). The frontend has no runtime package dependencies.

```sh
npm test
npm start
# Open http://localhost:4173
```

```sh
cd realm
gno fmt -diff .
gno lint .
gno test -v .
gnodev local -empty-blocks .
```

For local signing, use the `dev` chain and a development key. Local commitments use `dev` in the hash. The web generator targets Onyx. Use the included local fixtures or the library's `prepare('dev', poll, address, choice)` when working locally. Never reuse a test key with funds.

**한국어 안내** · 체험하기에서 수정 취소, 수정 성공, 조회 불가를 선택해 결과를 비교하세요. 파일 검증에서 해시를 직접 입력하면 네트워크 조회 없이 확인할 수 있습니다. 선택과 비밀값은 실제 공개 시점까지 공유하지 마세요. 투표 준비에서 Onyx 활성화 여부를 조회할 수 있습니다.

RC Local UI is a subset of Pretendard 1.3.9, bundled under the [SIL Open Font License](docs/ui-license.txt). No fonts are loaded from third-party servers.
