import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, Path, Pattern, Rect } from 'react-native-svg';
import { Image } from 'expo-image';
import { format } from 'date-fns';
import { flyerPalettes, fonts, type FlyerMotif } from '@/theme/tokens';
import { lowestPrice, money, allIn } from '@/lib/format';
import type { CookoutEvent } from '@/data/types';

/** Background art for a flyer. Pure vector so every poster is crisp and unique without stock photos. */
export const FlyerArt = memo(function FlyerArt({ motif, bg, ink, accent, w, h }: { motif: FlyerMotif; bg: string; ink: string; accent: string; w: number; h: number }) {
  const cx = w * 0.72;
  const cy = h * 0.3;
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      <Defs>
        <Pattern id="dots" width="14" height="14" patternUnits="userSpaceOnUse">
          <Circle cx="7" cy="7" r="2.4" fill={accent} opacity={0.35} />
        </Pattern>
        <Pattern id="grain" width="6" height="6" patternUnits="userSpaceOnUse">
          <Circle cx="1" cy="1" r="0.6" fill={ink} opacity={0.07} />
          <Circle cx="4" cy="3.5" r="0.5" fill={ink} opacity={0.05} />
        </Pattern>
      </Defs>
      <Rect width={w} height={h} fill={bg} />
      {motif === 'sun' && (
        <G>
          {Array.from({ length: 18 }).map((_, i) => {
            const a = (i / 18) * Math.PI * 2;
            const r = Math.max(w, h);
            const a2 = a + Math.PI / 36;
            return <Path key={i} d={`M${cx},${cy} L${cx + Math.cos(a) * r},${cy + Math.sin(a) * r} L${cx + Math.cos(a2) * r},${cy + Math.sin(a2) * r} Z`} fill={accent} opacity={0.14} />;
          })}
          <Circle cx={cx} cy={cy} r={w * 0.2} fill={accent} opacity={0.9} />
          <Circle cx={cx} cy={cy} r={w * 0.2 + 10} fill="none" stroke={accent} strokeWidth={2} opacity={0.5} />
        </G>
      )}
      {motif === 'flame' && (
        <G opacity={0.9}>
          {[0, 1, 2].map((i) => {
            const bx = w * (0.48 + i * 0.17);
            const s = 1 - i * 0.18;
            const bh = h * 0.45 * s;
            return <Path key={i} d={`M${bx},${h * 0.44} C${bx - 50 * s},${h * 0.44 - bh * 0.4} ${bx - 10 * s},${h * 0.44 - bh * 0.7} ${bx + 8 * s},${h * 0.44 - bh} C${bx + 14 * s},${h * 0.44 - bh * 0.6} ${bx + 55 * s},${h * 0.44 - bh * 0.45} ${bx + 30 * s},${h * 0.44} Z`} fill={i === 1 ? '#F0A928' : accent} opacity={0.85 - i * 0.15} />;
          })}
          <Rect x={w * 0.38} y={h * 0.44} width={w * 0.6} height={8} rx={4} fill={ink} opacity={0.35} />
        </G>
      )}
      {motif === 'stripes' && (
        <G>
          {Array.from({ length: 12 }).map((_, i) => (
            <Rect key={i} x={-w + i * 46} y={-20} width={20} height={h * 2} fill={accent} opacity={0.2} transform={`rotate(-28 ${w / 2} ${h / 2})`} />
          ))}
        </G>
      )}
      {motif === 'dots' && (
        <G>
          <Rect width={w} height={h * 0.62} fill="url(#dots)" />
          <Circle cx={w * 0.78} cy={h * 0.18} r={w * 0.16} fill={accent} />
          <Circle cx={w * 0.55} cy={h * 0.38} r={w * 0.09} fill={ink} opacity={0.85} />
        </G>
      )}
      {motif === 'wave' && (
        <G>
          {[0, 1, 2, 3].map((i) => (
            <Path key={i} d={`M0,${h * (0.16 + i * 0.09)} Q${w * 0.25},${h * (0.08 + i * 0.09)} ${w * 0.5},${h * (0.16 + i * 0.09)} T${w},${h * (0.16 + i * 0.09)}`} stroke={accent} strokeWidth={12} fill="none" opacity={0.55 - i * 0.1} strokeLinecap="round" />
          ))}
        </G>
      )}
      {motif === 'checker' && (
        <G opacity={0.22}>
          {Array.from({ length: 8 }).map((_, r) =>
            Array.from({ length: 8 }).map((__, col) => ((r + col) % 2 === 0 ? <Rect key={`${r}-${col}`} x={col * (w / 8)} y={r * (w / 8) - 10} width={w / 8} height={w / 8} fill={accent} /> : null)),
          )}
        </G>
      )}
      <Rect width={w} height={h} fill="url(#grain)" />
    </Svg>
  );
});

type Props = { event: CookoutEvent; width: number; height: number; hostName?: string; compact?: boolean; insetTop?: number };

/** A poster-style flyer: the visual identity of every event in the app. */
export function Flyer({ event, width, height, hostName, compact, insetTop = 0 }: Props) {
  if (width < 120) return <MiniFlyer event={event} width={width} height={height} />;
  const p = flyerPalettes[event.flyer.palette % flyerPalettes.length];
  const d = new Date(event.start);
  const price = lowestPrice(event);
  const titleSize = fitTitle(event.title, width - (compact ? 28 : 44), height - (compact ? 110 : 150) - insetTop - (compact ? 56 : event.tagline ? 120 : 92), compact ? Math.min(36, width / 6) : Math.min(68, width / 4.4));
  return (
    <View style={{ width, height, borderRadius: compact ? 18 : 26, overflow: 'hidden', backgroundColor: p.bg }}>
      <FlyerArt motif={event.flyer.motif} bg={p.bg} ink={p.ink} accent={p.accent} w={width} h={height} />
      {event.coverUri && (
        <>
          <Image source={{ uri: event.coverUri }} style={[StyleSheet.absoluteFill, { opacity: 0.92 }]} contentFit="cover" transition={300} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: p.bg, opacity: 0.35 }]} />
        </>
      )}
      {/* date stamp */}
      <View style={[s.stamp, { borderColor: p.ink, transform: [{ rotate: '-6deg' }] }, compact && { top: 12, left: 12, padding: 6 }, insetTop > 0 && { top: 18 + insetTop }]}>
        <Text style={[s.stampTop, { color: p.ink }, compact && { fontSize: 9 }]}>{format(d, 'EEE')}</Text>
        <Text style={[s.stampDay, { color: p.ink }, compact && { fontSize: 22, lineHeight: 24 }]}>{format(d, 'd')}</Text>
        <Text style={[s.stampTop, { color: p.ink }, compact && { fontSize: 9 }]}>{format(d, 'MMM')}</Text>
      </View>
      <View style={[s.bottom, compact && { padding: 14, gap: 4 }]}>
        <Text style={{ fontFamily: fonts.bodySemi, fontSize: compact ? 10 : 12, letterSpacing: 2, color: p.ink, opacity: 0.85, textTransform: 'uppercase' }}>
          {event.category}{event.isPrivate ? ' · Private' : ''}
        </Text>
        <Text numberOfLines={3} adjustsFontSizeToFit style={{ fontFamily: fonts.display, fontSize: titleSize, lineHeight: titleSize * 0.92, color: p.ink, letterSpacing: 0.3, textTransform: 'uppercase' }}>
          {event.title}
        </Text>
        {!compact && !!event.tagline && <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 15, color: p.ink, opacity: 0.9 }}>{event.tagline}</Text>}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: compact ? 4 : 10 }}>
          <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: compact ? 11 : 13, color: p.ink, opacity: 0.9 }}>
            {format(d, 'h:mm a')} · {event.venue.name || 'Venue TBA'}{hostName && !compact ? `\nHosted by ${hostName}` : ''}
          </Text>
          <View style={{ backgroundColor: p.ink, paddingHorizontal: compact ? 8 : 12, paddingVertical: compact ? 4 : 7, borderRadius: 999, transform: [{ rotate: '3deg' }] }}>
            <Text style={{ fontFamily: fonts.display, fontSize: compact ? 12 : 16, color: p.bg }}>{price === 0 ? 'FREE' : `FROM ${money(allIn(price))}`}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

/** Largest size where the title fits the box: longest word on one line, wrapped lines within the height (≈0.5em per uppercase glyph in Big Shoulders). */
function fitTitle(title: string, w: number, h: number, base: number) {
  const words = title.toUpperCase().split(/\s+/);
  for (let size = base; size > 12; size -= 1) {
    const cpl = Math.floor(w / (0.5 * size));
    if (words.some((x) => x.length > cpl)) continue;
    let lines = 1; let cur = 0;
    for (const x of words) { if (cur && cur + 1 + x.length > cpl) { lines++; cur = x.length; } else cur += (cur ? 1 : 0) + x.length; }
    if (lines <= 3 && lines * size * 0.92 <= h) return size;
  }
  return 12;
}

/** Thumbnail flyer: art, colour and the date — no small text to crowd it. */
function MiniFlyer({ event, width, height }: { event: CookoutEvent; width: number; height: number }) {
  const p = flyerPalettes[event.flyer.palette % flyerPalettes.length];
  const d = new Date(event.start);
  return (
    <View style={{ width, height, borderRadius: 14, overflow: 'hidden', backgroundColor: p.bg, alignItems: 'center', justifyContent: 'flex-end' }}>
      <FlyerArt motif={event.flyer.motif} bg={p.bg} ink={p.ink} accent={p.accent} w={width} h={height} />
      {event.coverUri && <Image source={{ uri: event.coverUri }} style={StyleSheet.absoluteFill} contentFit="cover" />}
      <View style={{ backgroundColor: p.ink, width: '100%', paddingVertical: 4, alignItems: 'center' }}>
        <Text style={{ fontFamily: fonts.bodySemi, fontSize: 9, letterSpacing: 1.2, color: p.bg, textTransform: 'uppercase' }}>{format(d, 'EEE')}</Text>
        <Text style={{ fontFamily: fonts.display, fontSize: Math.min(26, width / 3), lineHeight: Math.min(28, width / 2.8), color: p.bg }}>{format(d, 'd')}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  stamp: { position: 'absolute', top: 18, left: 18, borderWidth: 2, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, alignItems: 'center' },
  stampTop: { fontFamily: 'Archivo_600SemiBold', fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase' },
  stampDay: { fontFamily: 'BigShoulders_900Black', fontSize: 40, lineHeight: 40 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 22, gap: 6 },
});
