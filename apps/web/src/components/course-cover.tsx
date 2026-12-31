export function CourseCover({ url, title }: { url: string | null; title: string }) {
  if (!url) {
    return (
      <div
        aria-hidden
        className="grid aspect-video w-full place-items-center rounded-lg bg-muted text-3xl text-muted-foreground"
      >
        {title.charAt(0).toUpperCase()}
      </div>
    );
  }
  return (
    // The link is signed and expires, so image optimisation and caching do not apply.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="aspect-video w-full rounded-lg object-cover" />
  );
}
