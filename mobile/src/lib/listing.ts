/** Listing text without AI: used in demo builds and whenever the AI service isn't set up or fails. */
export function templateListing(i: { title?: string; category: string; notes?: string; items: { name: string; price: number }[]; venue?: string; tone?: string }) {
  const first = i.items[0]?.name;
  const title = (i.title || (first ? `${first} day` : `${i.category} in the neighborhood`)).slice(0, 40);
  const tagline = (first ? `${first}${i.items[1] ? ` and ${i.items[1].name.toLowerCase()}` : ''}, made fresh` : 'Come hungry, bring a friend').slice(0, 50);
  const menu = i.items.length ? ` On the menu: ${i.items.map((x) => x.name.toLowerCase()).join(', ')}.` : '';
  const where = i.venue ? ` Find us at ${i.venue}.` : '';
  const notes = i.notes ? ` ${i.notes.trim().replace(/\s+/g, ' ').replace(/[^.!?]$/, '$&.')}` : '';
  const close = i.tone === 'hype' ? ' When it’s gone, it’s gone, so grab yours early.' : i.tone === 'classy' ? ' Seats and plates are limited.' : ' Everybody’s welcome.';
  return { title, tagline, description: `${notes.trim() ? notes.trim() : `A ${i.category.toLowerCase()} for the neighborhood.`}${menu}${where}${close}`.trim().slice(0, 600) };
}
