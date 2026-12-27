import clsx from 'clsx';

export const INPUT_CLASSES = 'w-full py-2.5 px-4 text-sm text-white bg-white/[0.06] border-[1.5px] border-white/[0.12] focus:border-indigo-500/70 focus:bg-white/[0.08] rounded-lg outline-none transition-colors duration-150 font-sans placeholder:text-white/30';

/** One titled block of the public profile form. */
export function FormSection({ id, title, hint, children }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-20 bg-white/[0.04] border border-white/10 rounded-lg px-5 sm:px-6 py-5 sm:py-6 mb-5"
    >
      <h2 id={`${id}-title`} className="m-0 text-lg font-bold text-white">{title}</h2>
      {hint && <p className="m-0 mt-1 text-sm text-white/60 max-w-[70ch]">{hint}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** Labelled text input or textarea. Extra props go to the input. */
export function TextField({ id, label, hint, multiline = false, className, onChange, ...props }) {
  const Input = multiline ? 'textarea' : 'input';
  return (
    <div className={className}>
      <label htmlFor={id} className="block mb-1 text-sm font-semibold text-white/70">{label}</label>
      <Input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={clsx(INPUT_CLASSES, multiline && 'resize-y leading-normal')}
        {...props}
      />
      {hint && <p id={`${id}-hint`} className="m-0 mt-1 text-xs text-white/60">{hint}</p>}
    </div>
  );
}

/** On/off switch with its label on the right. */
export function Switch({ checked, onChange, children }) {
  return (
    <label className="inline-flex items-center gap-3 min-h-[44px] cursor-pointer">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative w-11 h-6 shrink-0 rounded-full bg-white/20 transition-colors peer-checked:bg-indigo-500 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white after:absolute after:top-1 after:left-1 after:w-4 after:h-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5"
      />
      <span className="text-sm font-semibold text-white">{children}</span>
    </label>
  );
}
