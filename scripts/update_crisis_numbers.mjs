#!/usr/bin/env node
/**
 * Veille automatisée des numéros officiels d'urgence et d'écoute — DÉCLIC
 *
 * Règle de sécurité absolue :
 * - Ce script interroge les sources institutionnelles officielles (.gouv.fr, 3114.fr, e-enfance.org, sosamitie.org).
 * - Si un numéro est confirmé sur sa page source officielle, sa date de vérification est mise à jour.
 * - Si une source est injoignable ou ne confirme pas explicitement le numéro,
 *   le numéro n'est JAMAIS deviné ni altéré : la dernière version vérifiée est conservée
 *   avec le statut "conserve_derniere_version_verifiee".
 *
 * Usage :
 *   node scripts/update_crisis_numbers.mjs           # vérifie et met à jour data/crisis_numbers.json
 *   node scripts/update_crisis_numbers.mjs --dry-run # vérifie sans écrire sur disque
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FETCH_TIMEOUT_MS = 12000;

/**
 * Normalise une chaîne pour rechercher un numéro avec ou sans espaces/points/tirets.
 */
export function pageConfirmsNumber(htmlText, numero) {
  if (!htmlText || !numero) return false;
  const digits = String(numero).replace(/\D/g, '');
  if (!digits) return false;
  const spacedPattern = digits.split('').join('[\\s.\\-\\u00A0]*');
  const rx = new RegExp(`(?:^|\\D)${spacedPattern}(?:\\D|$)`);
  return rx.test(htmlText);
}

/**
 * Vérifie un dispositif auprès de sa source officielle.
 * Ne modifie jamais le numéro ; ne fait que confirmer ou conserver l'état vérifié existant.
 */
export async function verifyDispositif(entry, { fetchImpl = fetch, todayIso = new Date().toISOString().slice(0, 10) } = {}) {
  const url = entry.source_verification_url || entry.source_officielle;
  const updated = { ...entry };

  if (!url) {
    updated.statut_verification = 'conserve_derniere_version_verifiee';
    return { entry: updated, confirmed: false, reason: 'URL de source officielle absente' };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'DECLIC-SafetyWatch/1.0 (+https://github.com/thierrymarteau1973-afk/declic)'
      }
    });

    if (!res.ok) {
      updated.statut_verification = 'conserve_derniere_version_verifiee';
      return { entry: updated, confirmed: false, reason: `HTTP ${res.status}` };
    }

    const html = await res.text();
    const confirmed = pageConfirmsNumber(html, entry.numero);

    if (confirmed) {
      updated.date_verification = todayIso;
      updated.statut_verification = 'verifie';
      return { entry: updated, confirmed: true, reason: 'Confirmé sur la source officielle' };
    }

    // Jamais de devinette : on conserve la dernière version vérifiée intacte
    updated.statut_verification = 'conserve_derniere_version_verifiee';
    return { entry: updated, confirmed: false, reason: 'Numéro non retrouvé dans le HTML reçu — dernière version vérifiée conservée' };
  } catch (err) {
    updated.statut_verification = 'conserve_derniere_version_verifiee';
    return { entry: updated, confirmed: false, reason: err?.name === 'AbortError' ? 'Timeout réseau' : (err?.message || 'Erreur réseau') };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function runWatch(dataPath, { dryRun = false, fetchImpl = fetch } = {}) {
  const raw = fs.readFileSync(dataPath, 'utf8');
  const payload = JSON.parse(raw);
  const todayIso = new Date().toISOString().slice(0, 10);

  if (!Array.isArray(payload.dispositifs)) {
    throw new Error('Format invalide : "dispositifs" doit être un tableau.');
  }

  const report = [];
  const nextDispositifs = [];

  for (const item of payload.dispositifs) {
    const res = await verifyDispositif(item, { fetchImpl, todayIso });
    nextDispositifs.push(res.entry);
    report.push({
      id: item.id,
      numero: item.numero,
      confirmed: res.confirmed,
      reason: res.reason
    });
  }

  const confirmedCount = report.filter((r) => r.confirmed).length;
  const nextPayload = {
    ...payload,
    derniere_verification_globale: confirmedCount > 0 ? todayIso : payload.derniere_verification_globale,
    dispositifs: nextDispositifs
  };

  if (!dryRun) {
    fs.writeFileSync(dataPath, `${JSON.stringify(nextPayload, null, 2)}\n`, 'utf8');
  }

  return { confirmedCount, total: report.length, report };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const dryRun = process.argv.includes('--dry-run');
  const dataPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data/crisis_numbers.json');

  runWatch(dataPath, { dryRun })
    .then(({ confirmedCount, total, report }) => {
      for (const r of report) {
        const icon = r.confirmed ? 'CONFIRME' : 'CONSERVE';
        console.log(`[${icon}] ${r.id} (${r.numero}) — ${r.reason}`);
      }
      console.log(`\nVeille terminée : ${confirmedCount}/${total} confirmé(s) en direct${dryRun ? ' (mode simulation)' : ''}.`);
    })
    .catch((err) => {
      console.error('Erreur critique de veille :', err);
      process.exit(1);
    });
}
