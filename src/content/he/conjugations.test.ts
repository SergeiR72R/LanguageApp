import { describe, expect, it } from 'vitest';
import type { HeConjugation } from '../types';
import { stripNikud } from '../../lib/lang';
import { unitModules } from './course';

const files = import.meta.glob<{ conjugations: HeConjugation[] }>('./conjugations/*.ts', { eager: true });
const all = Object.entries(files).flatMap(([f, m]) => m.conjugations.map((c) => ({ f, c })));
const plain = (s: string) => stripNikud(s).replace(/[^א-ת]/g, '');
const vocab = new Map(Object.values(unitModules).flatMap((m) => m.unit.vocab.filter((v) => v.pos === 'verb').map((v) => [stripNikud(v.de).trim(), v] as const)));
const HE = /^[֐-׿\s'״׳־]+$/;
const BINYANIM = ['paal', 'nifal', 'piel', 'pual', 'hifil', 'hufal', 'hitpael'];
const HIT = /^(הת|הש|הס|הצ|הז|הט|הד|היט|היצ|היז|היש|היס)/;

describe('Hebrew conjugation tables', () => {
  it('have no duplicate verbs', () => {
    const keys = all.map(({ c }) => plain(c.inf));
    expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
  });
  for (const { f, c } of all) {
    it(`${f.split('/').pop()} ${c.inf}`, () => {
      const errs: string[] = [];
      const need = (ok: boolean, msg: string) => ok || errs.push(msg);
      need(BINYANIM.includes(c.binyan), `binyan ${c.binyan}`);
      need(c.present.length === 4 && c.past.length === 9 && c.future.length === 8, 'lengths');
      need(!c.imperative || c.imperative.length === 3, 'imperative length');
      for (const x of [c.inf, ...c.present, ...c.past, ...c.future, ...(c.imperative ?? [])]) need(HE.test(x) && x.trim() === x && !!x, `not Hebrew: "${x}"`);
      const v = vocab.get(stripNikud(c.inf).trim());
      need(!!v, 'infinitive not in course vocab');
      if (v?.forms) {
        const pres = v.forms.split(';')[1]?.split(',').map((x) => x.trim()).filter(Boolean) ?? [];
        // the course's own present forms (B1 vocab has no nikud: compare letters only)
        if (pres.length === 4 && pres.every((x) => HE.test(x))) need(pres.map(plain).join(',') === c.present.map(plain).join(','), `present ≠ course forms: ${pres.join(',')}`);
        const past = /(?:עָבָר|עבר)[^:;]*:\s*([^;,(]+)/.exec(v.forms)?.[1].trim();
        if (past) need(plain(past) === plain(c.past[3]), `past 3ms ≠ course: ${past}`);
        const fut = /(?:עָתִיד|עתיד)[^:;]*:\s*([^;,(]+)/.exec(v.forms)?.[1].trim();
        if (fut) need(plain(fut) === plain(c.future[3]), `future 3ms ≠ course: ${fut}`);
      }
      need([...c.present, ...c.past].every((x) => x !== stripNikud(x)), 'present and past need nikud');
      const P = c.past.map(plain), F = c.future.map(plain), N = c.present.map(plain);
      need(P[0].endsWith('תי') && P[1].endsWith('ת') && P[2].endsWith('ת') && P[5].endsWith('נו') && P[6].endsWith('תם') && P[7].endsWith('תן') && P[8].endsWith('ו'), `past endings ${P.join(' ')}`);
      need(F[0].startsWith('א') && F[1].startsWith('ת') && F[2].startsWith('ת') && F[2].endsWith('י') && F[3].startsWith('י') && F[4].startsWith('ת') && F[5].startsWith('נ') && F[6].startsWith('ת') && F[6].endsWith('ו') && F[7].startsWith('י') && F[7].endsWith('ו'), `future affixes ${F.join(' ')}`);
      need(N[2].endsWith('ים') && N[3].endsWith('ות'), `present plural ${N.join(' ')}`);
      if (c.imperative) need(plain(c.imperative[1]).endsWith('י') && plain(c.imperative[2]).endsWith('ו'), `imperative ${c.imperative.join(' ')}`);
      if (!c.mixed && (c.binyan === 'piel' || c.binyan === 'pual' || c.binyan === 'hifil' || c.binyan === 'hufal')) need(N[0].startsWith('מ'), 'present must start with מ');
      if (c.mixed) {
        // nothing: pattern checks do not apply
      } else if (c.binyan === 'hitpael') need(/^מ/.test(N[0]) && HIT.test(P[3]), 'hitpael pattern');
      else if (c.binyan === 'nifal') need(N[0].startsWith('נ') && P[3].startsWith('נ'), 'nifal pattern');
      if (!c.mixed && (c.binyan === 'hifil' || c.binyan === 'hufal')) need(P[3].startsWith('ה'), 'hifil/hufal past must start with ה');
      if (c.binyan === 'pual' || c.binyan === 'hufal') need(!c.imperative, 'passive binyan has no imperative');
      expect(errs).toEqual([]);
    });
  }
});
