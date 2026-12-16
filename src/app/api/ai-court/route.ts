import { NextResponse } from 'next/server';
import type { AiCourtResponse, AiJudgePersonaId } from '@/types';

interface AiCourtRequest {
  action: 'respond_argument' | 'rule_objection' | 'deliver_verdict';
  persona: AiJudgePersonaId;
  caseTitle: string;
  courtName: string;
  plaintiffQuote: string;
  defenseQuote: string;
  guiltyPct: number;
  userSide?: 'plaintiff' | 'defense';
  userArgument?: string;
  objectionGrounds?: string;
  aiOpposingEnabled?: boolean;
}

const PERSONAS: Record<AiJudgePersonaId, { name: string; style: string }> = {
  vance: {
    name: 'Hon. Justice Vance',
    style:
      'Dry, prestigious Supreme Court gravitas applied absurdly to petty everyday disputes. Uses Latin legalisms sparingly and delivers deadpan zingers.',
  },
  sassy: {
    name: 'Judge Sassy',
    style:
      'Prime-time TV courtroom icon. Fast, hilarious, zero patience for flimsy excuses, loves calling out "audacity" and dramatic twists.',
  },
  textualist: {
    name: 'Justice Textualist',
    style:
      'Hyper-literal pedant obsessed with timestamps, exact measurements, technical loopholes, and unwritten social bylaws.',
  },
};

function buildPrompt(req: AiCourtRequest): string {
  const persona = PERSONAS[req.persona] ?? PERSONAS.vance;
  return `You are running a comedic entertainment virtual courtroom ("THE DOCKET" — Petty Law Only).
Judge Persona: ${persona.name} — ${persona.style}
Court: ${req.courtName}
Case Question: "${req.caseTitle}"
Plaintiff Position: ${req.plaintiffQuote}
Defense Position: ${req.defenseQuote}
Current Jury Guilty Lean: ${req.guiltyPct}%
Requested Action: ${req.action}
${req.userArgument ? `Latest Counsel Argument (${req.userSide}): "${req.userArgument}"` : ''}
${req.objectionGrounds ? `Pending Objection Grounds: "${req.objectionGrounds}"` : ''}
AI Opposing Counsel Active: ${Boolean(req.aiOpposingEnabled)}

Return STRICT JSON matching this TypeScript interface (keep every string crisp, witty, PG-13, max 2 sentences):
{
  "judgeComment": string,
  "opposingReply": string | undefined,
  "opposingSide": "plaintiff" | "defense" | undefined,
  "shouldObject": boolean,
  "objectionGrounds": string | undefined,
  "ruling": "sustained" | "overruled" | "guilty" | "not_guilty" | undefined,
  "telemetrySwing": number (integer between -9 and 9; positive favors Guilty/Plaintiff, negative favors Not Guilty/Defense),
  "suggestedSentence": string | undefined,
  "newClaimLabel": string | undefined (max 18 chars HUD pill label)
}`;
}

async function callGemini(prompt: string, apiKey: string): Promise<Partial<AiCourtResponse> | null> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.85,
        },
      }),
    }
  );
  if (!res.ok) return null;
  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return null;
  return JSON.parse(text);
}

async function callOpenAI(prompt: string, apiKey: string): Promise<Partial<AiCourtResponse> | null> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'You output valid JSON only for a comedic virtual courtroom game.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.85,
    }),
  });
  if (!res.ok) return null;
  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content;
  if (!text) return null;
  return JSON.parse(text);
}

function localComedicFallback(req: AiCourtRequest): AiCourtResponse {
  const persona = PERSONAS[req.persona] ?? PERSONAS.vance;
  const arg = (req.userArgument ?? '').trim();
  const lower = arg.toLowerCase();
  const userSide = req.userSide ?? 'plaintiff';
  const opposingSide: 'plaintiff' | 'defense' = userSide === 'plaintiff' ? 'defense' : 'plaintiff';

  if (req.action === 'rule_objection') {
    const sustained = Math.random() > 0.45;
    const judgeComment =
      req.persona === 'sassy'
        ? sustained
          ? `"SUSTAINED! Don't bring weak speculation into my courtroom—sit down and try harder!"`
          : `"OVERRULED! Oh please, let them cook—the Jury wants to hear this drama!"`
        : req.persona === 'textualist'
        ? sustained
          ? `"SUSTAINED under Section 4(b) of the Petty Rules of Evidence. Strike that claim from the holographic ledger."`
          : `"OVERRULED. The statement falls squarely within admissible everyday context. Proceed."`
        : sustained
        ? `"SUSTAINED. Counsel will confine their remarks to verifiable Exhibits rather than theatrical guesswork."`
        : `"OVERRULED. The bench finds the argument remarkably probative. The Jury may weigh it."`;

    return {
      provider: 'local-engine',
      judgeName: persona.name,
      judgeComment,
      ruling: sustained ? 'sustained' : 'overruled',
      telemetrySwing: sustained ? -6 : 5,
    };
  }

  if (req.action === 'deliver_verdict') {
    const isGuilty = req.guiltyPct >= 50;
    const sentences = [
      'Must buy the opposing party their favorite takeout + one fancy beverage within 72 hours.',
      'Sentenced to 30 days of zero veto power over group restaurant and movie picks.',
      'Must record a 15-second sincere apology delivered in dramatic Shakespearean English.',
      'Assigned middle-seat purgatory on the next trip + mandatory appetizer coverage.',
    ];
    const picked = sentences[Math.floor(Math.random() * sentences.length)];

    const judgeComment = isGuilty
      ? req.persona === 'sassy'
        ? `"GUILTY as charged (${req.guiltyPct}%)! The audacity was loud, the receipts were louder. Bailiff, enforce the sentence!"`
        : req.persona === 'textualist'
        ? `"By a decisive ${req.guiltyPct}% majority, the Court enters a finding of GUILTY. Unwritten social statutes have been breached."`
        : `"Having weighed the Exhibits and the Gallery’s thunderous pulse (${req.guiltyPct}%), this Court finds the Defendant GUILTY of First-Degree Petty Misconduct."`
      : `"NOT GUILTY (${100 - req.guiltyPct}% for Defense)! The Court refuses to criminalize basic human convenience. Case dismissed!"`;

    return {
      provider: 'local-engine',
      judgeName: persona.name,
      judgeComment,
      ruling: isGuilty ? 'guilty' : 'not_guilty',
      telemetrySwing: isGuilty ? 4 : -4,
      suggestedSentence: isGuilty ? picked : 'Acquitted! Plaintiff owes Defense one celebratory coffee.',
    };
  }

  // Action: respond_argument (User spoke -> AI Opposing Counsel counters + AI Judge reacts)
  const hasNumbersOrProof = /\d|receipt|photo|timestamp|minute|hour|exhibit|precedent|proof/.test(lower);
  const soundsEmotional = /always|never|literally|crazy|rude|crime|worst|everyone/.test(lower);
  const shouldObject = Boolean(req.aiOpposingEnabled && soundsEmotional && !hasNumbersOrProof && arg.length > 18);

  const swingMagnitude = hasNumbersOrProof ? 6 : 3;
  const swing = userSide === 'plaintiff' ? swingMagnitude : -swingMagnitude;

  const snippet = arg.length > 62 ? `${arg.slice(0, 62)}...` : arg || 'that claim';

  const opposingReply = req.aiOpposingEnabled
    ? opposingSide === 'defense'
      ? `"Hold on! Calling '${snippet}' a crime ignores real-world context—if there’s no posted sign forbidding it, my client acted within everyday custom!"`
      : `"Nice try, Defense! Saying '${snippet}' doesn't erase basic human courtesy—everybody in the Gallery knows the unwritten rule here!"`
    : undefined;

  const judgeComment =
    req.persona === 'sassy'
      ? hasNumbersOrProof
        ? `"Ooh, bringing actual receipts to the podium! The Jury Box just leaned forward on that one."`
        : `"Bold claim, Counsel—now back it up with a real Exhibit before Defense tears it to shreds!"`
      : req.persona === 'textualist'
      ? hasNumbersOrProof
        ? `"Noted. Quantifiable facts carry heightened weight on the telemetry scale."`
        : `"Objectively anecdotal, yet colorful. The court enters your statement into the docket."`
      : hasNumbersOrProof
      ? `"Compelling submission, Counsel. The holographic telemetry registers an immediate shift in the Jury Box."`
      : `"A passionate appeal to common sense. Opposing counsel, you have the floor to rebut."`;

  return {
    provider: 'local-engine',
    judgeName: persona.name,
    judgeComment,
    opposingReply,
    opposingSide,
    shouldObject,
    objectionGrounds: shouldObject
      ? `Hyperbole & Speculation! Counsel claimed "${snippet}" without a single verified Exhibit!`
      : undefined,
    telemetrySwing: swing,
    newClaimLabel: hasNumbersOrProof ? 'Verified Fact' : 'Live Point',
  };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as AiCourtRequest;
    const persona = PERSONAS[body.persona] ?? PERSONAS.vance;
    const prompt = buildPrompt(body);

    const geminiKey = process.env.GEMINI_API_KEY;
    const openaiKey = process.env.OPENAI_API_KEY;

    if (geminiKey) {
      try {
        const ai = await callGemini(prompt, geminiKey);
        if (ai?.judgeComment) {
          const result: AiCourtResponse = {
            provider: 'gemini',
            judgeName: persona.name,
            judgeComment: ai.judgeComment,
            opposingReply: ai.opposingReply,
            opposingSide: ai.opposingSide,
            shouldObject: Boolean(ai.shouldObject),
            objectionGrounds: ai.objectionGrounds,
            ruling: ai.ruling,
            telemetrySwing: Math.max(-9, Math.min(9, Number(ai.telemetrySwing) || 0)),
            suggestedSentence: ai.suggestedSentence,
            newClaimLabel: ai.newClaimLabel,
          };
          return NextResponse.json(result);
        }
      } catch {
        // Fall through to local comedic engine if API request fails
      }
    }

    if (openaiKey) {
      try {
        const ai = await callOpenAI(prompt, openaiKey);
        if (ai?.judgeComment) {
          const result: AiCourtResponse = {
            provider: 'openai',
            judgeName: persona.name,
            judgeComment: ai.judgeComment,
            opposingReply: ai.opposingReply,
            opposingSide: ai.opposingSide,
            shouldObject: Boolean(ai.shouldObject),
            objectionGrounds: ai.objectionGrounds,
            ruling: ai.ruling,
            telemetrySwing: Math.max(-9, Math.min(9, Number(ai.telemetrySwing) || 0)),
            suggestedSentence: ai.suggestedSentence,
            newClaimLabel: ai.newClaimLabel,
          };
          return NextResponse.json(result);
        }
      } catch {
        // Fall through to local engine
      }
    }

    return NextResponse.json(localComedicFallback(body));
  } catch (err) {
    return NextResponse.json(
      { error: 'AI Courtroom Director error', details: String(err) },
      { status: 500 }
    );
  }
}
