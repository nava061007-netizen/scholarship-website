/**
 * Compute days remaining until a YYYY-MM-DD deadline.
 */
function getDaysUntil(deadlineIso) {
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const parts = String(deadlineIso || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 999;
  const targetUtc = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  return Math.round((targetUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

function getUrgencyTier(daysLeft) {
  if (daysLeft < 0) return 'expired';
  if (daysLeft <= 7) return 'urgent';
  if (daysLeft <= 21) return 'soon';
  return 'open';
}

/**
 * Compute an explainable student-friendly eligibility match score and plain-English reasons.
 */
function scoreScholarshipForUser(scholarship, user) {
  const daysLeft = getDaysUntil(scholarship.deadline);
  const urgency = getUrgencyTier(daysLeft);
  const profile = user?.profile || {};

  let score = 68;
  const checks = [];

  // Degree level check
  const userDegree = profile.degreeLevel || 'Undergraduate';
  const degreeMatches =
    !scholarship.degreeLevels?.length ||
    scholarship.degreeLevels.includes(userDegree) ||
    scholarship.degreeLevels.includes('Any');

  if (degreeMatches) {
    score += 12;
    checks.push({ label: `Open to ${userDegree} students`, status: 'pass' });
  } else {
    score -= 28;
    checks.push({
      label: `For ${scholarship.degreeLevels.join(' / ')} (your profile: ${userDegree})`,
      status: 'warn',
    });
  }

  // GPA check
  const userGpa = Number(profile.gpa ?? 3.0);
  if (!scholarship.minGpa || scholarship.minGpa <= 0) {
    score += 8;
    checks.push({ label: 'No minimum GPA needed', status: 'pass' });
  } else if (userGpa >= scholarship.minGpa) {
    score += 8;
    checks.push({ label: `Your GPA (${userGpa.toFixed(1)}) meets ${scholarship.minGpa.toFixed(1)}+`, status: 'pass' });
  } else {
    score -= 20;
    checks.push({
      label: `Requires ${scholarship.minGpa.toFixed(1)}+ GPA (your profile: ${userGpa.toFixed(1)})`,
      status: 'warn',
    });
  }

  // Field of study check
  const userField = profile.fieldOfStudy || 'Any Major';
  const fieldMatches =
    scholarship.fields.includes('Any Major') ||
    userField === 'Any Major' ||
    scholarship.fields.includes(userField);

  if (fieldMatches) {
    score += 6;
    checks.push({
      label: scholarship.fields.includes('Any Major')
        ? 'Open to all majors'
        : `Matches your interest in ${userField}`,
      status: 'pass',
    });
  } else {
    score -= 16;
    checks.push({
      label: `Focused on ${scholarship.fields.join(', ')}`,
      status: 'warn',
    });
  }

  // Student-specific bonuses (First-Gen, International, Quick Apply)
  if (profile.firstGen && scholarship.tags.includes('First-Gen Friendly')) {
    score += 6;
    checks.push({ label: 'Built for first-generation students', status: 'pass' });
  }
  if (profile.international && scholarship.tags.includes('International OK')) {
    score += 8;
    checks.push({ label: 'Welcomes international students', status: 'pass' });
  }
  if (!scholarship.essayRequired) {
    checks.push({ label: 'No formal essay required', status: 'info' });
  }

  const boundedScore = Math.max(15, Math.min(99, score));
  return {
    ...scholarship,
    daysLeft,
    urgency,
    matchScore: boundedScore,
    eligibilityChecks: checks,
  };
}

module.exports = {
  getDaysUntil,
  getUrgencyTier,
  scoreScholarshipForUser,
};
