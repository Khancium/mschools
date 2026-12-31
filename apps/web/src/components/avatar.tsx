export function Avatar({ url, name }: { url: string | null | undefined; name: string }) {
  if (!url) {
    return (
      <div
        aria-hidden
        className="grid size-20 place-items-center rounded-full bg-muted text-2xl text-muted-foreground"
      >
        {name.charAt(0).toUpperCase()}
      </div>
    );
  }
  // The link is signed and expires, so image optimisation and caching do not apply.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={`Picture of ${name}`} className="size-20 rounded-full object-cover" />;
}
