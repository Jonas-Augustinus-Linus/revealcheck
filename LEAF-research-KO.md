# LEAF 설계 검토 · 누가 검토 비용을 내는가

2026년 12월 16일  ·  Portleaf Seal × RevealCheck

**추천은 안건별 후원이다.** 주최자가 문서 하나에 1 LEAF를 맡긴다. 지정된 검토자가 기록을 발급할 때 그 한 개만 쓴다. 검토자가 직접 LEAF를 살 필요가 없다. 지갑의 서명과 Gno 네트워크 비용은 별개다. 발급하지 못하고 기한이 지나면 요청자가 회수한다. 이 동작은 로컬 원장에서 시험했다. 공개 체인에서는 아직 서명 전이다.

검토할 때 가장 먼저 볼 지표는 매입량보다 후원을 받은 안건 중 몇 건이 실제 발급으로 이어졌는지다. 거래가 없어도 쓸 수 있고, 반복해서 사려는 주최자가 있는지 확인할 수 있다. 지금 배포하는 체험판에서는 매출이나 수요를 입증할 수 없다.

## 서비스 비용과 작업자 보상

### Helium

HNT를 소각해 데이터 이용료로 쓰는 Data Credits를 만든다. 이렇게 만든 Data Credits는 지갑 간에 양도할 수 없다 [EV-011] [EV-013] [EV-012]. (clm_005) [Helium](https://docs.helium.com/tokens/data-credit/) · [www.coinbase.com](https://www.coinbase.com/developer-platform/discover/protocol-guides/guide-to-helium)

LEAF를 자유롭게 보낼 수 있는 상태와 특정 안건에 묶인 상태로 나눴다. 후원분에만 이전 제한을 건다.

### Helium 위임

일반 이용자가 이미 맡긴 Data Credits를 다른 운영자에게 다시 위임하는 경로는 문서상 허용되지 않는다 [EV-011] [EV-013] [EV-014]. (clm_006) [Helium](https://docs.helium.com/tokens/data-credit/) · [iknowblockchain.com](https://iknowblockchain.com/chains/helium/)

발급자가 다른 사람에게 후원분을 보내거나 다른 안건에 쓸 수 없다. 이와 별도로 만료 후 요청자가 직접 회수할 수 있게 했다.

### Render

작업자가 받는 발행 보상과 고객이 작업용 크레딧을 얻을 때 소각하는 RENDER를 분리한다 [EV-015] [EV-016] [EV-017]. (clm_007) [Render Foundation](https://know.rendernetwork.com/basics/the-render-spl-token) · [support.maicoin.com](https://support.maicoin.com/en/support/solutions/articles/32000036964-render)

검토자 보수를 운영비와 별도로 입력한다. 발급으로 소진한 LEAF를 검토자에게 다시 발행하지 않는다.

### Chainlink

Payment Abstraction으로 다른 자산의 서비스 대금을 LINK로 바꿀 수 있다. 준비금에는 온체인 서비스 수수료와 기업 매출을 재원으로 삼아 LINK를 적립한다 [EV-018] [EV-019] [EV-020]. (clm_008) [Chainlink](https://chain.link/faqs) · [theblock.co](https://www.theblock.co/news/ecosystems/2025-08-07-chainlink-strategic-link-reserve-365988)

검토자 대신 요청자가 발급비를 부담할 수 있게 했다. 자동 환전은 도입하지 않았다. 준비금은 매입을 멈춘 채로 보관할 수 있다.

### The Graph

인덱서는 GRT를 예치하고 색인과 질의 처리를 맡는다. The Graph는 질의 수수료와 인덱싱 보상을 구분하며 보상에는 자격 요건이 있다 [EV-021] [EV-029] [EV-023] [EV-024]. (clm_009) [The Graph](https://thegraph.com/docs/en/indexing/overview/) · [assets-cms.kraken.com](https://assets-cms.kraken.com/files/51n36hrp/facade/1c6966c44166cf8717cdf89d6c196b85682e78ff.pdf)

완료한 발급과 보관 중인 후원 건수, 회수 건수를 따로 센다. 표 수에 비례하는 보상은 없다.

## 돈을 내고 얻는 권한의 한계

### Jupiter VRFD

개인용 Express Review는 JUP를 받고 우선 심사한다. 받은 JUP는 모아서 소각하며 승인 기준은 따로 적용한다 [EV-009] [EV-010] [EV-008]. (clm_004) [Jupiter](https://verified.jup.ag/faq) · [DefiLlama](https://defillama.com/protocol/jupiter)

후원자가 살 수 있는 것은 기록 발급 1건이다. 반대표만 공개된 투표도 검토 기록을 남길 수 있다.

### Kleros

최종 판정과 표가 일치한 배심원에게 PNK를 재분배한다 [EV-027] [EV-028]. (clm_011) [Kleros](https://docs.kleros.io/welcome/faq) · [Springer](https://link.springer.com/article/10.1365/s43439-023-00086-x)

문서가 같은지 대조하는 제품에서 다수 의견에 돈을 걸 이유가 없다. LEAF가 많아도 투표 권한이 커지지 않는다.

### UMA와 Polymarket

UMA의 제안과 이의 제기는 별도 단계다. Polymarket의 해당 시장에서는 반복 이의가 제기되면 DVM 투표로 넘어간다 . (clm_012) [UMA](https://raw.githubusercontent.com/UMAprotocol/uma-docs/master/protocol-overview/how-does-umas-oracle-work.md) · [Polymarket](https://docs.polymarket.com/concepts/resolution)

문서 대조와 투표, 발급과 결제를 나눈다. 분쟁 심판과 조건부 지급은 지원하지 않는다.

## 준비금을 쌓고 쓰는 기준

### Raydium

RAY 매입에 배정하는 비율은 AMM 스왑 수수료에 적용한다. 거래 원금과 풀 생성비는 Raydium의 매입 기준에서 뺀다 [EV-003] [EV-004] [EV-005]. (clm_002) [Raydium](https://docs.raydium.io/ray/ray-buybacks) · [DefiLlama](https://defillama.com/protocol/raydium)

Portleaf의 청구서 금액을 준비금 산식에 넣지 않는다.

### Pump.fun

플랫폼과 창작자, 유동성 공급자 수수료 항목은 구분된다. PUMP 매입 지갑에는 여러 상품의 재원이 모일 수 있다 [EV-025] [EV-026]. (clm_010) [pump.fun](https://pump.fun/docs/fees) · [DefiLlama](https://defillama.com/protocol/pump)

미사용 발급권·운영비·검토자 보수를 매입 재원에서 제외한다. 모든 거래에서 각 항목에 양수가 배정된다고 가정하지 않는다.

### BONK.fun과 Graphite

배분표에 적힌 GP 준비금 7.67%와 매입 후 소각된 금액은 별도 항목이다 [EV-001] [EV-002]. (clm_001) [bonk.fun](https://revenue.bonk.fun/) · [DefiLlama](https://raw.githubusercontent.com/DefiLlama/dimension-adapters/master/fees/graphite-protocol/index.ts)

발급 시 소진, 준비금 배정, 실제 매입 지출, 금고 잔량, 매입 후 소각을 각각 표시한다. 비율은 빌려오지 않는다.

### Jupiter DAO

Litterbox에 쌓인 JUP를 소각할지, 향후 수입을 어떻게 쓸지는 구분된 의제였다. 첫 안건은 이미 매입한 JUP 소각에 관한 것이었다 [EV-006] [EV-007] [EV-008]. (clm_003) [Jupiter](https://discuss.jup.ag/t/new-dao-vote-proposal-to-burn-the-litterbox/39627) · [SolanaFloor](https://solanafloor.com/news/jupiter-weighs-plan-to-drive-jup-token-emissions-to-net-zero)

모의 매입을 중단해도 보유 물량은 남는다. 금고 소각은 별도 버튼으로만 작동한다.

## 이번 구현에 적용한 기준

| 상황 | 원장 처리 | 검증 화면 |
|---|---|---|
| 직접 발급 | 발급자 잔액에서 1개 소진 | 발급자 부담 |
| 요청자 후원 | 남은 기한 30일 이내에 안건 지문으로 1개 예치 | 후원분 보관 중 |
| 후원 안건 발급 | 지정 발급자가 후원분만 1개 소진 | 요청자 후원으로 발급 |
| 기한 내 미발급 | 만료 이후 요청자가 회수를 직접 호출 | 회수 전과 회수 완료 구분 |
| 다른 파일, 잘못된 금액, 중복 발급 | 소진 없음 | 조건 불일치 또는 거부 |

모의 정산은 1 LEAF당 1 GNOT, 10개 중 6개 사용을 가정한다. 운영비 4 GNOT에 검토자 보수 1 GNOT를 더하면 남는 돈은 1 GNOT다. 여기에서 예시 적립률 25%를 적용하면 0.25 GNOT다. 보수까지 지출한 결과가 0 이하면 적립하지 않는다. 매입은 이 잔액이 허용하는 만큼만 진행할 수 있고, 매입 후 소각은 별도다. 이는 요금 제안이나 환매 약속으로 볼 수 없다.

## Confidence · 검증 범위

공개 문서, 구현 코드, 집계 기준과 독립 자료를 대조했다. 하나의 기관이 관리하는 여러 페이지를 독립 출처로 중복 계산하지 않았다. 가격과 미래 수익률은 평가하지 않았다. 아래 링크의 날짜가 비어 있는 자료는 확인일을 기준으로 읽었다.

## Refuted · 배제한 해석

우선 심사 비용을 내면 승인된다는 해석, 준비금에 배정한 돈이 전부 당일 소각된다는 해석은 채택하지 않았다. 이들 주장은 각 서비스의 승인 기준과 자금 이동 단계를 섞는다.

## Unresolved · 미확인 사항

LEAF의 유상 수요, 적정 가격, 검토자 보수의 실제 집행, 외부 거래소 유동성은 확인되지 않았다. 총량 10개로 시연하는 설계에는 추가 발행 기능이 없다. 모두 소진하면 더 발급할 수 없다. 공개 네트워크에서 코드와 발행 이력을 되돌릴 수 없으므로 담당자가 이 제약을 검토해야 한다. 다른 플랫폼의 지갑 집계 역시 일자별 전수 회계 감사로 해석할 수 없다.

## 부록 · 출처와 평가

공식 기술 문서와 원자료는 B, 독립 기사와 분석은 C, 보조 해설은 D로 분류했다. 자료를 만든 기관과 확인일을 아래에 적었다. EV 번호는 조사 시점 원문 대조표에서 쓴 식별자다.

- src_001 · B · bonk.fun · 2026-12-16 확인 · [BONK.fun Revenue Distribution](https://revenue.bonk.fun/)
- src_002 · B · DefiLlama · 2026-12-16 확인 · [Graphite Protocol Revenue and Fees](https://defillama.com/protocol/graphite-protocol)
- src_003 · B · defillama.com · 2026-12-16 확인 · [DefiLlama Graphite Protocol fee adapter](https://raw.githubusercontent.com/DefiLlama/dimension-adapters/master/fees/graphite-protocol/index.ts)
- src_004 · B · Raydium · 2026-12-16 확인 · [Buybacks](https://docs.raydium.io/ray/ray-buybacks)
- src_005 · B · Raydium · 2026-12-16 확인 · [Protocol fees](https://docs.raydium.io/ray/protocol-fees)
- src_006 · B · DefiLlama · 2026-12-16 확인 · [Raydium methodology — AMM and Pool Creation](https://defillama.com/protocol/raydium)
- src_007 · B · Jupiter · 2025-10-28 · [New DAO vote: Proposal to Burn the Litterbox](https://discuss.jup.ag/t/new-dao-vote-proposal-to-burn-the-litterbox/39627)
- src_008 · C · SolanaFloor · 2026-02-13 · [Jupiter Weighs Plan to Drive $JUP Token Emissions to Net Zero for the Rest of 2026](https://solanafloor.com/news/jupiter-weighs-plan-to-drive-jup-token-emissions-to-net-zero)
- src_009 · B · DefiLlama · 2026-12-16 확인 · [Jupiter methodology — Litterbox and VRFD](https://defillama.com/protocol/jupiter)
- src_010 · B · Jupiter · 2026-12-16 확인 · [VRFD FAQ — Why is my token not verified?](https://verified.jup.ag/faq)
- src_011 · B · Jupiter · 2026-12-16 확인 · [Bringing Order to Solana’s Token Layer with VRFD](https://academy.jup.ag/lessons/jupiter-vrfd)
- src_012 · B · Helium · 2026-12-16 확인 · [Data Credit](https://docs.helium.com/tokens/data-credit/)
- src_013 · C · Coinbase · 2026-12-16 확인 · [Guide to Helium](https://www.coinbase.com/developer-platform/discover/protocol-guides/guide-to-helium)
- src_014 · B · Helium · 2026-12-16 확인 · [Fund An OUI Using HNT](https://docs.helium.com/iot/run-an-lns/fund-an-oui-using-hnt/)
- src_015 · D · iKnow Blockchain · 2026-12-16 확인 · [Helium (HNT)](https://iknowblockchain.com/chains/helium/)
- src_016 · B · Render Network · 2026-12-16 확인 · [The RENDER SPL Token](https://know.rendernetwork.com/basics/the-render-spl-token)
- src_017 · B · Render Foundation · 2026-12-16 확인 · [Frequently Asked Questions](https://renderfoundation.com/faq)
- src_018 · C · MaiCoin · 2026-09-22 · [RENDER](https://support.maicoin.com/en/support/solutions/articles/32000036964-render)
- src_019 · B · Chainlink · 2026-12-16 확인 · [Chainlink FAQs](https://chain.link/faqs)
- src_020 · B · Chainlink · 2025-08-07 · [Introducing the Chainlink Reserve: Creating a Strategic LINK Token Reserve](https://chain.link/blog/chainlink-reserve-strategic-link-reserve)
- src_021 · C · James Hunt, The Block · 2025-08-07 · [Chainlink launches strategic LINK reserve, funded by onchain and offchain revenue](https://www.theblock.co/news/ecosystems/2025-08-07-chainlink-strategic-link-reserve-365988)
- src_022 · B · The Graph · 2026-12-16 확인 · [Indexing Overview](https://thegraph.com/docs/en/indexing/overview/)
- src_023 · B · Payward Canada (Kraken) · 2025-09-05 · [Crypto Asset Statement — The Graph (GRT)](https://assets-cms.kraken.com/files/51n36hrp/facade/1c6966c44166cf8717cdf89d6c196b85682e78ff.pdf) 1쪽
- src_024 · B · The Graph · 2026-12-16 확인 · [What changes with Graph Horizon?](https://thegraph.com/docs/en/graph-horizon/what-changes/)
- src_025 · B · The Graph · 2026-12-16 확인 · [Indexing Rewards Eligibility](https://thegraph.com/docs/en/indexing/rewards-eligibility/)
- src_026 · B · pump.fun · 2026-12-16 확인 · [Fees](https://pump.fun/docs/fees)
- src_027 · B · DefiLlama · 2026-12-16 확인 · [Pump methodology](https://defillama.com/protocol/pump)
- src_028 · B · Kleros · 2026-12-16 확인 · [Kleros FAQ](https://docs.kleros.io/welcome/faq)
- src_029 · B · Springer · 2026-12-16 확인 · [Applying blockchain to the modern legal system](https://link.springer.com/article/10.1365/s43439-023-00086-x)
- src_030 · B · UMA · 2026-12-16 확인 · [How does UMA work?](https://raw.githubusercontent.com/UMAprotocol/uma-docs/master/protocol-overview/how-does-umas-oracle-work.md)
- src_031 · B · Polymarket · 2026-12-16 확인 · [Resolution](https://docs.polymarket.com/concepts/resolution)
