export type {
  Side,
  Score,
  KickType,
  MatchEvent,
  MatchEventType,
  MatchResult,
  MatchSetup,
  MatchStats,
  SelectedTeam,
  Venue,
  VenueId,
  SeriesStakes,
  SeriesWrap,
  SeriesContext,
  PriorRecord,
  ChannelTryBreakdown,
  PlayerStatLine,
  PlayerOfMatch,
  MatchBroadcast,
  PreMatchSpeech,
  Segment,
  SegmentSlot,
  ScorelineBucket,
  PhaseBucket,
  IconicMoment,
} from './types'
export { attackEdges, simulateMatch } from './simulate'
export { pickIconicMoment, renderIconicLine, iconicMomentSegment } from './iconicMoment'
export { makeRng, chance, pick, gauss } from './rng'
export type { Rng } from './rng'
export { TUNING, chooseKickType, resolveKick, kickSkill } from './ratings'
export type { KickOutcome, KickContext, KickResolveContext } from './ratings'
export { channelStrength, matchupRead, verdict, MATCHUP_EDGE } from './matchup'
export type { EdgeMatchup, HeadToHead, MatchupVerdict } from './matchup'
export { originLabel, deriveWrap } from './series'
export { renderCommentary, bucketScoreline, bucketPhase } from './commentary'
export type { CommentaryContext, CommentaryInput } from './commentary'
export { buildBroadcast, yourEdgeFor, yourEdgePhrase } from './broadcast'
export { PERSONAS, MAROONS_VOICES, BLUES_VOICES } from './personas'
export type { Persona, PersonaId, PersonaRole } from './personas'
export { COACHING, DEFAULT_PLAN, goalOdds, rallyStrength } from './coaching'
export type {
  AttackFocus,
  AttackStyle,
  AwayChoice,
  BenchSnapshot,
  CoachCall,
  CoachingSetup,
  Decision,
  DecisionKind,
  DecisionOption,
  DefenceStyle,
  GamePlan,
  LiveState,
  Shot,
  ShotKind,
  Strike,
  TeamTalk,
} from './coaching'
