/*! Paušál Lab — engine pro výpočet paušální daně vs. výdajových paušálů (ČR, 2026–2027).
 *  Všechny sazby a částky jsou z veřejných zdrojů (Finanční správa, ČSSZ, zákony 586/1992 a 589/1992).
 *  Engine nic neposílá a neukládá; počítá jen v prohlížeči.
 */
(function (root) {
  'use strict';

  var YEARS = {
    2026: {
      label: '2026',
      avgWage: 48967,          // průměrná mzda pro účely ZDP (nařízení vlády č. 365/2025 Sb.)
      thresh23: 1762812,       // 36násobek průměrné mzdy
      slevaPoplatnik: 30840,
      slevaManzel: 24840,
      manzelPrijemLimit: 68000,
      deti: [15204, 22320, 27840],
      bonusMinPrijem: 134400,  // 6násobek minimální mzdy 22 400 Kč
      socialRate: 0.292,
      socialBase: 0.55,
      socialMinMonth: 5005,    // od 1. 7. 2026 (novela vrátila základ na 35 % průměrné mzdy)
      socialMaxBase: 2350416,  // 48násobek průměrné mzdy
      healthRate: 0.135,
      healthBase: 0.5,
      healthMinMonth: 3306,
      // měsíční paušální záloha: [celkem, daň, důchodové, zdravotní]
      pausal: [
        { total: 9162, tax: 100, social: 5756, health: 3306 },
        { total: 16745, tax: 4963, social: 8191, health: 3591 },
        { total: 27139, tax: 9320, social: 12527, health: 5292 }
      ],
      pausalJanJune: 9984,     // I. pásmo leden–červen 2026, od července 9 162 Kč se zpětnou platností
      pausalOverpay: 4932
    },
    2027: {
      label: '2027',
      avgWage: 51663,          // nařízení vlády č. 177/2026 Sb.
      thresh23: 1859868,
      slevaPoplatnik: 30840,
      slevaManzel: 24840,
      manzelPrijemLimit: 68000,
      deti: [15204, 22320, 27840],
      bonusMinPrijem: 149400,  // 6násobek minimální mzdy 24 900 Kč
      socialRate: 0.292,
      socialBase: 0.55,
      socialMinMonth: 5281,
      socialMaxBase: 2479824,
      healthRate: 0.135,
      healthBase: 0.5,
      healthMinMonth: 3488,
      pausal: [
        { total: 9661, tax: 100, social: 6073, health: 3488 },
        { total: 16745, tax: 4963, social: 8191, health: 3591 },
        { total: 27139, tax: 9320, social: 12527, health: 5292 }
      ],
      pausalJanJune: null,
      pausalOverpay: 0
    }
  };

  // Stropy výdajových paušálů (§ 7 odst. 7 ZDP) — stejné pro 2026 i 2027.
  var CAPS = { 0.8: 1600000, 0.6: 1200000, 0.4: 800000 };

  // Horní limity rozhodných příjmů pro jednotlivá pásma.
  function bandFor(revenue, rate) {
    if (!(revenue >= 0)) { return null; }
    if (revenue > 2000000) { return null; }
    if (rate >= 0.8) { return 1; }                       // 80 %: I. pásmo až do 2 mil. Kč
    if (rate >= 0.6) { return revenue <= 1500000 ? 1 : 2; } // 60 %: I. do 1,5 mil., jinak II.
    return revenue <= 1000000 ? 1 : (revenue <= 1500000 ? 2 : 3); // 40 %
  }

  function floorTo(n, step) { return Math.floor(n / step) * step; }
  function roundDown(n) { return Math.floor(n + 1e-9); }

  function compute(opt) {
    var year = +opt.year === 2026 ? 2026 : 2027;
    var Y = YEARS[year];
    var revenue = Math.max(0, +opt.revenue || 0);
    var rate = +opt.rate;
    if (!CAPS[rate]) { rate = 0.6; }
    var children = Math.max(0, Math.min(5, Math.floor(+opt.children || 0)));
    var spouse = !!opt.spouse;
    var vat = !!opt.vat;
    var employed = !!opt.employed;
    var actualCosts = (opt.actualCosts === '' || opt.actualCosts == null || isNaN(+opt.actualCosts))
      ? null : Math.max(0, +opt.actualCosts);

    /* ---------- výdajové paušály ---------- */
    var cap = CAPS[rate];
    var deemed = Math.min(revenue * rate, cap);
    var gross = Math.max(0, revenue - deemed);          // dílčí základ daně § 7
    var base = floorTo(gross, 100);                     // základ daně na stokoruny dolů
    var taxBefore = roundDown(
      0.15 * Math.min(base, Y.thresh23) + 0.23 * Math.max(0, base - Y.thresh23)
    );
    var slevaSpouse = spouse ? Y.slevaManzel : 0;
    var slevy = Y.slevaPoplatnik + slevaSpouse;
    var taxAfterSlevy = Math.max(0, taxBefore - slevy);

    var childCredit = 0;
    for (var i = 0; i < children; i++) {
      childCredit += Y.deti[Math.min(i, 2)];
    }
    var bonusEligible = childCredit > 0 && revenue >= Y.bonusMinPrijem;
    var taxFinal = bonusEligible
      ? taxAfterSlevy - childCredit                       // daňový bonus se vyplácí
      : Math.max(0, taxAfterSlevy - childCredit);         // jen do nuly

    var socialBaseReal = gross * Y.socialBase;
    var social = Math.ceil(Y.socialRate * Math.min(socialBaseReal, Y.socialMaxBase) - 1e-9);
    var socialMin = Y.socialMinMonth * 12;
    if (social < socialMin) { social = socialMin; }

    var healthBaseReal = gross * Y.healthBase;
    var health = Math.ceil(Y.healthRate * healthBaseReal - 1e-9);
    var healthMin = Y.healthMinMonth * 12;
    if (health < healthMin) { health = healthMin; }

    var regularTotal = taxFinal + social + health;

    /* ---------- paušální daň ---------- */
    var band = bandFor(revenue, rate);
    var pausalEligible = !!band && !vat && !employed;
    var pausalReason = '';
    if (!band) { pausalReason = 'revenue'; }
    else if (vat) { pausalReason = 'vat'; }
    else if (employed) { pausalReason = 'employed'; }

    var p = band ? Y.pausal[band - 1] : null;
    var pausalAnnual = p ? p.total * 12 : null;

    var diff = pausalAnnual == null ? null : regularTotal - pausalAnnual;
    var winner = diff == null ? 'regular' : (diff > 0 ? 'pausal' : (diff < 0 ? 'regular' : 'tie'));

    /* ---------- čistý výnos, pokud známe skutečné výdaje ---------- */
    var net = null;
    if (actualCosts != null) {
      net = {
        pausal: revenue - actualCosts - pausalAnnual,
        regular: revenue - actualCosts - regularTotal,
        diff: (revenue - actualCosts - regularTotal) - (revenue - actualCosts - pausalAnnual)
      };
    }

    return {
      year: year,
      revenue: revenue,
      rate: rate,
      cap: cap,
      children: children,
      spouse: spouse,
      vat: vat,
      employed: employed,
      deemed: deemed,
      gross: gross,
      base: base,
      taxBefore: taxBefore,
      slevaPoplatnik: Y.slevaPoplatnik,
      slevaSpouse: slevaSpouse,
      taxAfterSlevy: taxAfterSlevy,
      childCredit: childCredit,
      slevy: slevy,
      bonusEligible: bonusEligible,
      taxFinal: taxFinal,
      social: social,
      socialMin: socialMin,
      health: health,
      healthMin: healthMin,
      regularTotal: regularTotal,
      band: band,
      pausalEligible: pausalEligible,
      pausalReason: pausalReason,
      pausalMonthly: p ? p.total : null,
      pausalMonthlyTax: p ? p.tax : null,
      pausalMonthlySocial: p ? p.social : null,
      pausalMonthlyHealth: p ? p.health : null,
      pausalTax: p ? p.tax * 12 : null,
      pausalSocial: p ? p.social * 12 : null,
      pausalHealth: p ? p.health * 12 : null,
      pausalAnnual: pausalAnnual,
      diff: diff,
      winner: winner,
      net: net
    };
  }

  var api = { YEARS: YEARS, CAPS: CAPS, bandFor: bandFor, compute: compute };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  root.CZCalc = api;
})(typeof window !== 'undefined' ? window : this);
