import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  LEAGUE_TIERS,
  calculateBonusXp,
  calculateSessionXp,
  computeBotScoreAt,
  computeHeartsRegen,
  decrementOneHeart,
  evaluatePaywallTriggers,
  evaluateSimulatedAds,
  evaluateStreakUpdate,
  formatTimezoneOffsetFromMinutes,
  getBaseXpForSession,
  getEffectiveItemPriceSmt,
  getLeagueRuleset,
  getLocalDateKey,
  getRequiredRepairSessions,
  getWeekKeyAndBounds,
  isStreakRepairEligible,
  parseOffsetHours,
  rankCohortMembers,
} from '@ape-acu/shared';

describe('XP formulas', () => {
  it('computes base XP for all session types and completed repeat rules', () => {
    assert.equal(getBaseXpForSession({ sessionType: 'LESSON', nodePreviousState: 'active' }), 10);
    assert.equal(getBaseXpForSession({ sessionType: 'LESSON', nodePreviousState: 'passed' }), 5);
    assert.equal(getBaseXpForSession({ sessionType: 'UNIT_REVIEW' }), 20);
    assert.equal(getBaseXpForSession({ sessionType: 'LEGENDARY', nodePreviousState: 'passed' }), 40);
    assert.equal(getBaseXpForSession({ sessionType: 'LEGENDARY', nodePreviousState: 'legendary' }), 5);
    assert.equal(getBaseXpForSession({ sessionType: 'MISTAKES_REVIEW' }), 20);
    assert.equal(getBaseXpForSession({ sessionType: 'GLOSSARY_MATCH', isGlossaryRepeatToday: false }), 10);
    assert.equal(getBaseXpForSession({ sessionType: 'GLOSSARY_MATCH', isGlossaryRepeatToday: true }), 5);
    assert.equal(getBaseXpForSession({ sessionType: 'EARNBACK' }), 10);
    assert.equal(getBaseXpForSession({ sessionType: 'LESSON', failed: true }), 0);
  });

  it('computes combo bonus capped at 5 XP and 2x boost multiplier', () => {
    assert.equal(
      calculateBonusXp({ maxInLessonStreak: 4, challengeCount: 5, completedWithHeartsRemaining: true }),
      4,
    );
    assert.equal(
      calculateBonusXp({ maxInLessonStreak: 12, challengeCount: 10, completedWithHeartsRemaining: true }),
      5,
    );
    assert.equal(
      calculateBonusXp({ maxInLessonStreak: 5, challengeCount: 5, completedWithHeartsRemaining: false }),
      0,
    );

    const now = Date.UTC(2026, 11, 2, 12, 0, 0);
    const boosted = calculateSessionXp({
      sessionType: 'LESSON',
      nodePreviousState: 'active',
      maxInLessonStreak: 5,
      challengeCount: 5,
      completedWithHeartsRemaining: true,
      boostExpiresAtMs: now + 900_000,
      nowMs: now,
    });
    assert.equal(boosted.baseXp, 10);
    assert.equal(boosted.bonusXp, 5);
    assert.equal(boosted.boostApplied, true);
    assert.equal(boosted.multiplier, 2);
    assert.equal(boosted.totalXp, 30);

    const expired = calculateSessionXp({
      sessionType: 'LESSON',
      nodePreviousState: 'active',
      maxInLessonStreak: 5,
      challengeCount: 5,
      completedWithHeartsRemaining: true,
      boostExpiresAtMs: now - 1000,
      nowMs: now,
    });
    assert.equal(expired.boostApplied, false);
    assert.equal(expired.totalXp, 15);
  });
});

describe('Streak, timezone rollover, freezes and repair', () => {
  it('handles timezoneOffset parsing, HHMM formatting and 86400s day rollover', () => {
    assert.equal(parseOffsetHours('-300'), -3);
    assert.equal(parseOffsetHours('-500'), -5);
    assert.equal(parseOffsetHours('-0330'), -3.5);
    assert.equal(parseOffsetHours('invalid'), -5);

    assert.equal(formatTimezoneOffsetFromMinutes(180), '-300');
    assert.equal(formatTimezoneOffsetFromMinutes(240), '-400');
    assert.equal(formatTimezoneOffsetFromMinutes(120), '-200');
    assert.equal(formatTimezoneOffsetFromMinutes(-330), '+530');
    assert.equal(formatTimezoneOffsetFromMinutes(0), '+000');
    assert.equal(parseOffsetHours(formatTimezoneOffsetFromMinutes(180)), -3);

    // 2026-12-03T01:30:00Z is 2026-12-02 22:30 in Fortaleza/Brasília (UTC-3 = "-300")
    const brtLateNight = Date.UTC(2026, 11, 3, 1, 30, 0);
    const beforeMidnightLocal = Date.UTC(2026, 11, 3, 2, 30, 0);
    const afterMidnightLocal = Date.UTC(2026, 11, 3, 3, 5, 0);
    assert.equal(getLocalDateKey(brtLateNight, '-300'), '2026-12-02');
    assert.equal(getLocalDateKey(beforeMidnightLocal, '-300'), '2026-12-02');
    assert.equal(getLocalDateKey(afterMidnightLocal, '-300'), '2026-12-03');
  });

  it('consumes society_streak_freeze before streak_freeze and rejects freezes bought after last active day', () => {
    const day3Ms = Date.UTC(2026, 11, 4, 15, 0, 0); // 2026-12-04 in -300
    const day1PurchaseMs = Date.UTC(2026, 11, 1, 14, 0, 0); // 2026-12-01 (valid)
    const latePurchaseMs = Date.UTC(2026, 11, 3, 14, 0, 0); // after 2026-12-01 end of day (invalid for gap)

    const covered = evaluateStreakUpdate({
      currentStreak: 5,
      longestStreak: 5,
      previousStreak: 0,
      lastValidStreakDate: '2026-12-01',
      timezoneOffset: '-300',
      nowMs: day3Ms,
      gainedXpToday: 10,
      availableFreezes: [
        { id: 1, itemId: 'streak_freeze', quantity: 2, purchasedAtMs: day1PurchaseMs },
        { id: 2, itemId: 'society_streak_freeze', quantity: 1, purchasedAtMs: day1PurchaseMs },
      ],
    });

    assert.equal(covered.currentStreak, 6);
    assert.deepEqual(covered.frozenDateKeys, ['2026-12-02', '2026-12-03']);
    assert.equal(covered.consumedFreezeIds[0]?.itemId, 'society_streak_freeze');
    assert.equal(covered.consumedFreezeIds[0]?.units, 1);
    assert.equal(covered.consumedFreezeIds[1]?.itemId, 'streak_freeze');
    assert.equal(covered.consumedFreezeIds[1]?.units, 1);

    const lateFreezeRejected = evaluateStreakUpdate({
      currentStreak: 5,
      longestStreak: 5,
      previousStreak: 0,
      lastValidStreakDate: '2026-12-01',
      timezoneOffset: '-300',
      nowMs: day3Ms,
      gainedXpToday: 10,
      availableFreezes: [{ id: 3, itemId: 'streak_freeze', quantity: 2, purchasedAtMs: latePurchaseMs }],
    });
    assert.equal(lateFreezeRejected.streakLost, true);
    assert.equal(lateFreezeRejected.previousStreak, 5);
    assert.equal(lateFreezeRejected.currentStreak, 1);
  });

  it('computes streak repair session counts and 48h eligibility window', () => {
    assert.equal(getRequiredRepairSessions(3), 3);
    assert.equal(getRequiredRepairSessions(10), 3);
    assert.equal(getRequiredRepairSessions(11), 4);
    assert.equal(getRequiredRepairSessions(30), 4);
    assert.equal(getRequiredRepairSessions(31), 5);
    assert.equal(getRequiredRepairSessions(101), 6);

    const lostAt = Date.UTC(2026, 11, 1, 12, 0, 0);
    assert.equal(isStreakRepairEligible(5, lostAt, lostAt + 47 * 3600 * 1000), true);
    assert.equal(isStreakRepairEligible(5, lostAt, lostAt + 49 * 3600 * 1000), false);
    assert.equal(isStreakRepairEligible(2, lostAt, lostAt + 1000), false);
  });
});

describe('Economy, hearts 18000s regen, simulated ads and paywalls', () => {
  it('decrements and regenerates hearts in 18000s segments', () => {
    const t0 = Date.UTC(2026, 11, 2, 10, 0, 0);
    const after1 = decrementOneHeart({ hearts: 5, maxHearts: 5, nextHeartRefillAt: null, nowMs: t0 });
    assert.equal(after1.hearts, 4);
    assert.equal(Date.parse(after1.nextHeartRefillAt!), t0 + 18_000_000);

    const after2 = decrementOneHeart({
      hearts: after1.hearts,
      maxHearts: 5,
      nextHeartRefillAt: after1.nextHeartRefillAt,
      nowMs: t0 + 60_000,
    });
    assert.equal(after2.hearts, 3);

    // After 10 hours (36000s = 2 segments), recovers 2 hearts back to 5
    const regened = computeHeartsRegen({
      hearts: after2.hearts,
      maxHearts: 5,
      nextHeartRefillAt: after2.nextHeartRefillAt,
      nowMs: t0 + 2 * 18_000_000,
    });
    assert.equal(regened.hearts, 5);
    assert.equal(regened.nextHeartRefillAt, null);
  });

  it('enforces store prices, simulated ad blocking, house ads cooldowns and paywall triggers', () => {
    assert.equal(getEffectiveItemPriceSmt('health_refill', 2, false), 0);
    assert.equal(getEffectiveItemPriceSmt('health_refill', 3, false), 350);
    assert.equal(getEffectiveItemPriceSmt('health_refill_reactive', 3, false), 450);
    assert.equal(getEffectiveItemPriceSmt('legendary_attempt', 5, true), 0);
    assert.equal(getEffectiveItemPriceSmt('legendary_attempt', 5, false), 100);

    const nowMs = Date.UTC(2026, 11, 5, 12, 0, 0);
    const createdOldMs = nowMs - 72 * 3600 * 1000;

    const blockedByFlag = evaluateSimulatedAds({
      slot: 'SESSION_END',
      adsSimDisableCondition: 'disable_banners',
      isTrialUser: false,
      hasPlus: false,
      schoolsMode: false,
      ageRestricted: false,
      accountCreatedAtMs: createdOldMs,
      nowMs,
      currentStreak: 7,
    });
    assert.equal(blockedByFlag.showBannerAd, false);
    assert.equal(blockedByFlag.blockedReason, 'flag_ads_sim_disable_test');
    assert.equal(blockedByFlag.houseAd?.id, 'house_immersive_trial');

    const eligible = evaluateSimulatedAds({
      slot: 'SESSION_END',
      adsSimDisableCondition: 'control',
      isTrialUser: false,
      hasPlus: false,
      schoolsMode: false,
      ageRestricted: false,
      accountCreatedAtMs: createdOldMs,
      nowMs,
      currentStreak: 4,
      bannerShowCount: 1,
      bannerLastShowMs: nowMs - 2 * 86_400_000,
    });
    assert.equal(eligible.showBannerAd, true);
    assert.equal(eligible.houseAd?.id, 'house_banner_acervo');

    const triggers = evaluatePaywallTriggers({
      hearts: 0,
      unlimitedHearts: false,
      hasPlus: false,
      subscriptionTier: 'free',
      currentStreak: 7,
      gemsSmt: 250,
      streakFreezeCount: 0,
      freezeUsedRecently: true,
      streakRepairEligible: true,
      practiceHubPreviewEnabled: false,
      pesquisadorEmaEnabled: true,
    });
    assert.ok(triggers.includes('EMPTY_HEARTS'));
    assert.ok(triggers.includes('STREAK_REPAIR'));
    assert.ok(triggers.includes('STREAK_FREEZE_RECURRING'));
    assert.ok(triggers.includes('IMMERSIVE_TRIAL_MILESTONE'));
    assert.ok(triggers.includes('PRACTICE_HUB_GATE'));
  });
});

describe('Leagues with 10 tiers and 29 deterministic bots', () => {
  it('ranks cohort members and assigns promotion/demotion zones accurately', () => {
    assert.equal(LEAGUE_TIERS.length, 10);
    const bronze = getLeagueRuleset(0);
    assert.equal(bronze.numPromoted, 10);
    assert.equal(bronze.numDemoted, 0);

    const diamond = getLeagueRuleset(9);
    assert.equal(diamond.numPromoted, 10);
    assert.equal(diamond.numDemoted, 5);
    assert.equal(diamond.hasDiamondTournament, true);

    const bounds = getWeekKeyAndBounds(Date.UTC(2026, 11, 2, 15, 0, 0), '-300');
    assert.match(bounds.weekKey, /^\d{4}-W\d{2}$/);
    const botScore = computeBotScoreAt(200, Date.parse(bounds.startsAt) + 3 * 86_400_000, Date.parse(bounds.startsAt), Date.parse(bounds.endsAt), 0);
    assert.ok(botScore > 0 && botScore <= 200);

    const members = Array.from({ length: 30 }, (_, i) => ({
      memberId: i === 0 ? 'user-1' : `bot-${i}`,
      isBot: i !== 0,
      isCurrentUser: i === 0,
      displayName: i === 0 ? 'Estudante' : `Bot ${i}`,
      avatarPreset: 'jandaia-carnauba',
      scoreXp: i === 0 ? 999 : 500 - i * 10,
      dailyTargetXp: 20,
      reactionCode: null,
    }));

    const ranked = rankCohortMembers(members, diamond);
    assert.equal(ranked[0]?.memberId, 'user-1');
    assert.equal(ranked[0]?.promoted, true);
    assert.equal(ranked[0]?.rewardSmt, 120);
    assert.equal(ranked[25]?.demoted, true);
    assert.equal(ranked[29]?.demoted, true);
  });
});
