// 생성: 2026-12-10 16:40 (KST)
// 공고 2.6.6항: 동작의 결과 글. 화면마다 1개만 둔다
export default function ResultBox({ message }: { message: string }) {
  return (
    <p data-testid="result" aria-live="polite" className="result">
      {message}
    </p>
  );
}
