import logo from "@/assets/arshi-logo.png";

export function ArshiLogo({ size = 56, className = "" }: { size?: number; className?: string }) {
  return (
    <img src={logo} alt="Arshi Naturals" width={size} height={size} className={className} style={{ objectFit: "contain" }} />
  );
}

export function ArshiWordmark({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <ArshiLogo size={42} />
      <div className="leading-tight">
        <div className="font-display text-xl tracking-wide">Arshi Naturals</div>
        <div className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">Pure • Traditional • Natural</div>
      </div>
    </div>
  );
}
