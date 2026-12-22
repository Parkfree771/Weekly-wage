import ContentGuide from '@/components/content-guide/ContentGuide';

export default function GuardianFrontierPage() {
  return (
    <ContentGuide
      title="로아 가디언 프론티어 보상 정리"
      lead="동료와 함께만 들어가는 캐릭터 주간 콘텐츠입니다. 시즌 동안 가디언 세 마리를 상대로 층을 올리며, 모든 콘텐츠 중 가장 높은 성장을 요구합니다."
      image="/content/guardian-frontier.webp"
      imageAlt="로아 가디언 프론티어 보상 정리 - 로스트아크 2부 가디언 프론티어"
      release="2026.12.23"
      tags={['주간', '캐릭터 단위', '동료 전용', '시즌제']}
      facts={[
        { label: '진행', value: '동료와만 입장' },
        { label: '시즌 가디언', value: '3마리' },
        { label: '보상 주기', value: '주간 (캐릭터)' },
        { label: '랭킹', value: '2월 추가 · 직업 각인별' },
      ]}
      rewardHeading="로아 가디언 프론티어 보상"
      rewards={[
        { name: '최초 클리어 보상', desc: '처음 클리어하면 받는 보상' },
        { name: '주간 최고 층 보상', desc: '그 주에 클리어한 가장 높은 층을 기준으로 매주 지급' },
        { name: '랭킹 보상', desc: '2월 업데이트. 클래스가 아닌 직업 각인별 순위, 서포터는 따로 집계' },
      ]}
      sections={[
        {
          heading: '가디언 프론티어 진행 방식',
          items: [
            '파티원 대신 동료와 함께만 들어갈 수 있습니다.',
            '내 전투력과 동료 성장도를 끝까지 끌어올리는 콘텐츠로, 모든 콘텐츠 중 가장 높은 성장을 요구합니다.',
            '시즌 동안 가디언 세 마리를 처치하며 층을 올립니다. 기존 가디언의 아종도 등장합니다.',
          ],
        },
        {
          heading: '가디언 프론티어 보상 주기와 랭킹',
          items: [
            '캐릭터 단위 주간 콘텐츠라 캐릭터마다 보상을 받습니다.',
            '랭킹은 2월에 추가되며, 직업 각인별로 따로 순위를 매깁니다.',
          ],
        },
      ]}
      source="2026.12.19 윈터 쇼케이스 발표 기준 · 보상 수치는 12/23 업데이트 후 정리합니다"
    />
  );
}
