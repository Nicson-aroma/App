type StatusCardProps = {
  title: string;
  description: string;
};

export function StatusCard({ title, description }: StatusCardProps) {
  return (
    <section className="rounded-3xl border border-slate-300 bg-white p-8 shadow-sm">
      <h2 className="text-2xl font-semibold">{title}</h2>
      <p className="mt-3 max-w-3xl text-base leading-7 text-slate-600">
        {description}
      </p>
    </section>
  );
}

