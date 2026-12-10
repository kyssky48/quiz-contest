// 생성: 2026-12-10 17:02 (KST)
// 시각 칸 읽기와 화면 표시(R-CON-5, 공고 2.6.10항). 서버 시간대 설정을 쓰지 않고 직접 계산한다

const KST_OFFSET_MINUTES = 9 * 60;
const INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?$/;

function invalid(): never {
  throw new Error('QZ_INVALID: 시각 형식이 맞지 않음(예: 2026-12-15T09:00)');
}

// 「2026-12-15T09:00」(datetime-local)과 「2026-12-15T09:00:00+09:00」을 받는다. 시간대가 없으면 한국 시각
export function parseKstInput(text: string): Date {
  const m = INPUT.exec(String(text ?? '').trim());
  if (!m) invalid();
  const [, y, mo, d, h, mi, s = '0', ms = '0', zone] = m;
  const year = Number(y);
  const month = Number(mo);
  const day = Number(d);
  const hour = Number(h);
  const minute = Number(mi);
  const second = Number(s);
  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) invalid();

  let offset = KST_OFFSET_MINUTES;
  if (zone === 'Z') {
    offset = 0;
  } else if (zone) {
    const sign = zone.startsWith('-') ? -1 : 1;
    const oh = Number(zone.slice(1, 3));
    const om = Number(zone.slice(4, 6));
    if (oh > 14 || om > 59) invalid();
    offset = sign * (oh * 60 + om);
  }

  const wall = Date.UTC(year, month - 1, day, hour, minute, second, Number(ms.padEnd(3, '0')));
  // 2월 30일처럼 넘어간 날짜는 거절한다
  const check = new Date(wall);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) invalid();
  return new Date(wall - offset * 60_000);
}

const KST_PARTS = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

// 화면에 보일 대회 상태. 응시 가능 여부의 판정은 DB가 DB 시각으로 한다(여기는 표시만)
export type ContestStatusLabel = '시작 전' | '진행 중' | '끝남';

export function contestStatus(startsAt: string, endsAt: string, now: Date): ContestStatusLabel {
  const t = now.getTime();
  if (t < new Date(startsAt).getTime()) return '시작 전';
  if (t < new Date(endsAt).getTime()) return '진행 중';
  return '끝남';
}

// 화면 표시: 「2026-12-15 09:00」(한국 시각)
export function formatKst(value: Date | string): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  const p = Object.fromEntries(KST_PARTS.formatToParts(date).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}
