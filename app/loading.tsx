export default function Loading() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="font-mono text-sm space-y-2">
        <p className="text-muted-foreground">
          <span className="text-primary">$</span> skillshub loading
        </p>
        <p className="text-muted-foreground">
          <span className="text-primary">&gt;</span> 正在加载
          <span className="inline-flex w-8">
            <span className="animate-pulse">...</span>
          </span>
        </p>
        <span className="inline-block w-2 h-4 bg-primary animate-[pulse_1s_steps(2)_infinite]" />
      </div>
    </div>
  )
}
