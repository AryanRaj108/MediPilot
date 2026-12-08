export function CardSkeleton({ count = 3 }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl bg-white/75 dark:bg-[#08324B]/80 backdrop-blur-md p-5 ring-1 ring-teal-500/20 dark:ring-teal-300/20 animate-pulse space-y-3"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-teal-500/20 dark:bg-teal-400/20" />
            <div className="space-y-2 flex-1">
              <div className="h-4 bg-teal-500/20 dark:bg-teal-400/20 rounded w-2/3" />
              <div className="h-3 bg-teal-500/15 dark:bg-teal-400/15 rounded w-1/2" />
            </div>
          </div>
          <div className="h-3 bg-teal-500/15 dark:bg-teal-400/15 rounded w-full" />
          <div className="h-9 bg-teal-500/20 dark:bg-teal-400/20 rounded-xl w-full" />
        </div>
      ))}
    </div>
  )
}
