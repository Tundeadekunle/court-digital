export type CourtCategory =
  | 'etiquette'
  | 'food'
  | 'roommate'
  | 'dating'
  | 'chat';

export type TrialPhaseId =
  | 'opening'
  | 'exhibits'
  | 'cross'
  | 'closing'
  | 'deliberation'
  | 'verdict';

export type VerdictVote = 'guilty' | 'not_guilty' | 'split';

export type PillTone = 'teal' | 'coral' | 'amber' | 'slate';

export type CourtRole = 'judge' | 'plaintiff' | 'defense' | 'juror' | 'gallery';

export type AiJudgePersonaId = 'vance' | 'sassy' | 'textualist';

export interface ClaimNode {
  id: string;
  shortLabel: string;
  fullText: string;
  tone: PillTone;
  swing: number;
  exhibitSummary?: string;
}

export interface DefenseNode {
  id: string;
  badge: string;
  label: string;
  fullText: string;
  tone: PillTone;
  shape: 'pill' | 'tile' | 'circle';
  action: 'spotlight' | 'objection';
  grounds?: string;
  swing: number;
}

export interface ExhibitItem {
  id: string;
  code: string;
  title: string;
  submittedBy: 'Plaintiff' | 'Defense';
  timestamp: string;
  caption: string;
  senderMasked: string;
  messageA: string;
  messageB: string;
  keyFinding: string;
}

export interface CourtCase {
  id: string;
  category: CourtCategory;
  courtName: string;
  status: 'LIVE NOW' | 'JURY OPEN' | 'SUMMONS ACCEPTED' | 'TRENDING' | 'INTAKE VOTE' | 'CONCLUDED';
  mode: string;
  title: string;
  plaintiffHandle: string;
  plaintiffRole: string;
  plaintiffInitials: string;
  plaintiffQuote: string;
  defenseHandle: string;
  defenseRole: string;
  defenseInitials: string;
  defenseQuote: string;
  judgeName: string;
  judgeTitle: string;
  judgeQuote: string;
  guiltyPct: number;
  galleryCount: number;
  upvotes: number;
  proposedSentence: string;
  winningQuote: string;
  citedPrecedent: string;
  plaintiffClaims: ClaimNode[];
  defenseNodes: DefenseNode[];
  exhibits: ExhibitItem[];
  needsDefender?: boolean;
}

export interface JurorSeat {
  id: number;
  name: string;
  vote: VerdictVote;
  mood: string;
  isUser?: boolean;
}

export interface GalleryMessage {
  id: string;
  handle: string;
  text: string;
  tone: 'teal' | 'coral' | 'amber' | 'bailiff';
  time: string;
  audioUrl?: string;
}

export interface PrecedentItem {
  id: string;
  category: CourtCategory;
  courtName: string;
  title: string;
  summary: string;
  ruling: 'GUILTY' | 'NOT GUILTY' | 'UPHELD';
  pct: number;
  citations: number;
  sentence: string;
}

export interface UserCareer {
  xp: number;
  casesJudged: number;
  objectionsRuled: number;
  verdictsCast: number;
}

export interface RoomParticipant {
  id: string;
  handle: string;
  role: CourtRole;
  cameraOn?: boolean;
  joinedAt: number;
}

export type CourtSyncEvent =
  | { type: 'PHASE_CHANGE'; phaseIdx: number; senderId: string }
  | { type: 'GAVEL_SLAM'; by: string; line: string; senderId: string }
  | { type: 'CONTEMPT'; target: 'plaintiff' | 'defense'; seconds: number; senderId: string }
  | { type: 'SPOTLIGHT'; side: 'PLAINTIFF' | 'DEFENSE' | 'BENCH'; text: string; tone: PillTone; swing: number; judgeLine: string; senderId: string }
  | { type: 'OBJECTION_RAISED'; grounds: string; by: 'Defense' | 'Plaintiff'; senderId: string }
  | { type: 'OBJECTION_RULED'; ruling: 'sustained' | 'overruled'; judgeLine: string; swing: number; senderId: string }
  | { type: 'ARGUMENT_SUBMITTED'; side: 'plaintiff' | 'defense'; handle: string; argument: string; senderId: string }
  | { type: 'JURY_VOTE'; seatId: number; vote: VerdictVote; voterName: string; delta: number; senderId: string }
  | { type: 'GALLERY_CHAT'; message: GalleryMessage; senderId: string }
  | { type: 'GALLERY_REACTION'; key: 'order' | 'gasp' | 'cap' | 'drama'; delta: number; senderId: string }
  | { type: 'AI_TURN'; judgeComment: string; opposingReply?: string; opposingSide?: 'plaintiff' | 'defense'; objectionGrounds?: string; swing: number; sentence?: string; senderId: string };

export interface SystemStatus {
  supabase: boolean;
  livekit: boolean;
  aiProvider: 'gemini' | 'openai' | 'local-engine';
}

export interface AiCourtResponse {
  provider: 'gemini' | 'openai' | 'local-engine';
  judgeName: string;
  judgeComment: string;
  opposingReply?: string;
  opposingSide?: 'plaintiff' | 'defense';
  shouldObject?: boolean;
  objectionGrounds?: string;
  ruling?: 'sustained' | 'overruled' | 'guilty' | 'not_guilty';
  telemetrySwing: number;
  suggestedSentence?: string;
  newClaimLabel?: string;
}
