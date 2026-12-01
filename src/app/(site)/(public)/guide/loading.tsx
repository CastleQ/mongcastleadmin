/** 이용 가이드 탭을 누른 직후, 데이터가 오기 전까지 보이는 뼈대 ((public) 구역이라 (admin)/loading.tsx 가 안 걸린다) */
export default function Loading() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="불러오는 중">
      <div className="mb-4 flex items-start justify-between">
        <div className="h-8 w-32 rounded bg-zinc-200 sm:h-9" />
        <div className="h-7 w-32 rounded bg-zinc-200" />
      </div>
      <div className="mb-4 h-10 border-b-2 border-zinc-200" />
      <div className="h-48 rounded-lg bg-zinc-100" />
    </div>
  );
}
