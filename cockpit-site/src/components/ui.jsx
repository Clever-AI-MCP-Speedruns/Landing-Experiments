const BASE = 'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors text-center whitespace-normal sm:whitespace-nowrap select-none disabled:opacity-45 disabled:cursor-not-allowed'
const VARIANTS = {
  primary: 'bg-ink text-white hover:bg-ink-3',
  mark: 'bg-mark text-ink hover:bg-[#f5c800]',
  ghost: 'border border-line bg-white text-ink hover:border-ink',
  ghostDark: 'border border-white/30 text-white hover:border-white hover:bg-white/5',
  quiet: 'text-mute hover:text-ink hover:bg-mist',
  danger: 'border border-line bg-white text-bad hover:border-bad',
}
const SIZES = {
  md: 'min-h-11 px-5 text-[15px]',
  sm: 'min-h-11 sm:min-h-10 px-3.5 text-sm',
}

export function Btn({ as: Tag = 'button', variant = 'primary', size = 'md', className = '', ...rest }) {
  const extra = Tag === 'button' && !rest.type ? { type: 'button' } : {}
  return <Tag className={`${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${className}`} {...extra} {...rest} />
}

export function Tick({ className = '' }) {
  return <svg aria-hidden="true" className={`shrink-0 ${className}`} width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3 3 7-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
}

export function Container({ className = '', wide = false, children }) {
  return <div className={`mx-auto w-full ${wide ? 'max-w-[1400px]' : 'max-w-[1200px]'} px-4 sm:px-6 lg:px-8 ${className}`}>{children}</div>
}

export function H2({ as: Tag = 'h2', children, className = '', ...rest }) {
  return <Tag {...rest} className={`text-[30px] leading-[1.1] font-semibold sm:text-[36px] lg:text-[40px] ${className}`}>{children}</Tag>
}

export function Lede({ children, className = '' }) {
  return <p className={`mt-4 max-w-[62ch] text-[17px] leading-relaxed text-mute ${className}`}>{children}</p>
}

export function Arrow({ size = 16, className = '' }) {
  return <svg aria-hidden="true" className={className || undefined} width={size} height={size} viewBox="0 0 16 16" fill="none"><path d="M3 8h9m-3.5-4L12 8l-3.5 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
}
