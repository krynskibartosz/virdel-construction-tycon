import { GoogleGenAI, Type } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import type { AdvisorReport, GameState } from '@/lib/sim/types';

function summarizeStateForAdvisor(state: GameState) {
  return {
    day: state.day,
    hour: Number(state.hour.toFixed(1)),
    cashEur: Math.round(state.cash),
    reputation: state.reputation,
    dailyFixedOverhead: state.dailyFixedOverhead,
    warehouseLevel: state.warehouseLevel,
    warehouseStock: state.warehouseStock,
    workers: state.workers.map((w) => ({
      name: w.name,
      specialty: w.specialty,
      skill: w.skill,
      dailyWage: w.dailyWage,
      morale: w.morale,
      status: w.status,
      assignedSiteId: w.assignedSiteId,
    })),
    equipment: state.equipment.map((e) => ({
      name: e.name,
      broken: e.broken,
      condition: Math.round(e.condition),
      assignedSiteId: e.assignedSiteId,
    })),
    vehicles: state.vehicles.map((v) => ({
      name: v.name,
      status: v.status,
      capacity: v.capacity,
    })),
    sites: state.sites.map((s) => ({
      id: s.id,
      name: s.name,
      status: s.status,
      progress: s.progress,
      qualityScore: Math.round(s.qualityScore),
      quotedPrice: s.quotedPrice,
      costSpent: s.costSpent,
      deadlineDay: s.deadlineDay,
      blockedReason: s.blockedReason,
      milestoneInvoiced: s.milestoneInvoiced,
      finalInvoiced: s.finalInvoiced,
    })),
    pendingInvoices: state.invoices
      .filter((i) => i.status !== 'paid')
      .map((i) => ({ id: i.id, amount: i.amount, dueDay: i.dueDay, status: i.status })),
    suppliers: state.suppliers.map((sup) => ({
      name: sup.name,
      delayDaysRemaining: sup.delayDaysRemaining,
      shortageMaterial: sup.shortageMaterial,
    })),
  };
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim().length < 10) {
    return NextResponse.json(
      {
        error:
          'Clé GEMINI_API_KEY non configurée sur le serveur. Utilisez l’analyse locale déterministe (100 % hors-ligne) ou configurez une clé API dans les secrets.',
        code: 'API_KEY_MISSING',
      },
      { status: 503 }
    );
  }

  let body: { state?: GameState; question?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Requête JSON invalide.' }, { status: 400 });
  }

  if (!body.state || typeof body.state.day !== 'number') {
    return NextResponse.json({ error: 'État de simulation manquant.' }, { status: 400 });
  }

  const snapshot = summarizeStateForAdvisor(body.state);
  const userQuestion = (body.question || '').trim().slice(0, 300);

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const prompt = `Tu es un conseiller stratégique pour une PME belge fictive de rénovation (Virdel Rénovation SRL) dans un jeu de simulation de gestion de chantier.
Analyse l'état structuré suivant et propose 3 à 4 décisions concrètes, pragmatiques, en français, en mentionnant explicitement l'incertitude (aléas, délais clients, pannes, ruptures).

État actuel de la simulation (JSON) :
${JSON.stringify(snapshot, null, 2)}

${userQuestion ? `Question spécifique du dirigeant : ${userQuestion}` : 'Donne un diagnostic global et les priorités opérationnelles des 3 prochains jours.'}`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'Réponds uniquement en français professionnel clair et concis. N’invente aucun chiffre absent du JSON ; exprime clairement les incertitudes et hypothèses.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING, description: 'Synthèse exécutive en 2 phrases max.' },
            cashRunwayDays: {
              type: Type.INTEGER,
              description: 'Autonomie de trésorerie estimée en jours ouvrés.',
            },
            overallRisk: {
              type: Type.STRING,
              description: 'Exactement une valeur parmi : Maîtrisé, Vigilance, Critique.',
            },
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  action: { type: Type.STRING },
                  expectedImpact: { type: Type.STRING },
                  confidence: {
                    type: Type.STRING,
                    description: 'Exactement une valeur parmi : Élevée, Moyenne, Incertaine.',
                  },
                  uncertaintyNote: { type: Type.STRING },
                },
                required: ['title', 'action', 'expectedImpact', 'confidence', 'uncertaintyNote'],
              },
            },
            assumptions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            uncertaintyDisclosure: {
              type: Type.STRING,
              description: 'Avertissement clair sur les limites et incertitudes de cette analyse.',
            },
          },
          required: [
            'summary',
            'cashRunwayDays',
            'overallRisk',
            'recommendations',
            'assumptions',
            'uncertaintyDisclosure',
          ],
        },
      },
    });

    const raw = (response.text ?? '').trim();
    if (!raw) {
      return NextResponse.json(
        { error: 'Réponse vide du conseiller IA. Réessayez ou utilisez l’analyse locale.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(raw) as Omit<AdvisorReport, 'source' | 'generatedAtDay'>;
    const overallRisk =
      parsed.overallRisk === 'Critique' || parsed.overallRisk === 'Vigilance'
        ? parsed.overallRisk
        : 'Maîtrisé';

    const report: AdvisorReport = {
      source: 'gemini',
      generatedAtDay: body.state.day,
      summary: parsed.summary,
      cashRunwayDays: Math.max(0, Math.round(parsed.cashRunwayDays || 0)),
      overallRisk,
      recommendations: (parsed.recommendations || []).slice(0, 4).map((r) => ({
        title: r.title,
        action: r.action,
        expectedImpact: r.expectedImpact,
        confidence:
          r.confidence === 'Élevée' || r.confidence === 'Incertaine' ? r.confidence : 'Moyenne',
        uncertaintyNote: r.uncertaintyNote,
      })),
      assumptions: (parsed.assumptions || []).slice(0, 4),
      uncertaintyDisclosure: parsed.uncertaintyDisclosure,
    };

    return NextResponse.json({ report });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur inconnue du service IA';
    return NextResponse.json(
      {
        error: `Le service IA n’a pas pu répondre (${message}). L’analyse locale déterministe reste disponible sans connexion.`,
        code: 'UPSTREAM_ERROR',
      },
      { status: 502 }
    );
  }
}
