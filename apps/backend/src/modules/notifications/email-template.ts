const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!,
  );

interface Content {
  name: string;
  title: string;
  body: string;
  /** The page that the notification is about. */
  link: string;
  settingsLink: string;
}

/** The same content as plain text and HTML. Names and titles are written by users. */
export function renderEmail({ name, title, body, link, settingsLink }: Content) {
  const footer = "You can choose which emails you receive in your profile:";
  const paragraphs = body
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join("");
  return {
    subject: title.replace(/\s+/g, " "),
    text: `Hello ${name},\n\n${title}\n\n${body}\n\n${link}\n\n--\n${footer} ${settingsLink}\n`,
    html: `<!doctype html>
<html lang="en"><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#171717;max-width:560px;margin:0 auto;padding:24px">
<p>Hello ${escapeHtml(name)},</p>
<h1 style="font-size:20px">${escapeHtml(title)}</h1>
${paragraphs}
<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#171717;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Open mschools</a></p>
<p style="font-size:12px;color:#666">${footer} <a href="${escapeHtml(settingsLink)}">${escapeHtml(settingsLink)}</a></p>
</body></html>`,
  };
}
