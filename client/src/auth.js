const MODELIST_ACCESS_TOKEN_KEY = 'modelistAccessToken';
const MODELIST_PROFILE_KEY = 'modelistProfile';
const MODELIST_REFRESH_TOKEN_KEY = 'modelistRefreshToken';
const JUDGE_ACCESS_TOKEN_KEY = 'judgeAccessToken';
const JUDGE_PROFILE_KEY = 'judgeProfile';
const JUDGE_REFRESH_TOKEN_KEY = 'judgeRefreshToken';

function readStorage(key, parse = false) {
  try {
    const value = localStorage.getItem(key) ?? sessionStorage.getItem(key);
    if (!value) return null;
    return parse ? JSON.parse(value) : value;
  } catch { return null; }
}

function writeStorage(key, value, stringify = false) {
  try {
    sessionStorage.removeItem(key);
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, stringify ? JSON.stringify(value) : value);
  } catch { /* ignore */ }
}

let _accessToken = (() => readStorage(MODELIST_ACCESS_TOKEN_KEY))();
let _judgeAccessToken = (() => readStorage(JUDGE_ACCESS_TOKEN_KEY))();
let _modelistProfile = (() => readStorage(MODELIST_PROFILE_KEY, true))();
let _judgeProfile = (() => readStorage(JUDGE_PROFILE_KEY, true))();
let _modelistRefreshToken = (() => readStorage(MODELIST_REFRESH_TOKEN_KEY))();
let _judgeRefreshToken = (() => readStorage(JUDGE_REFRESH_TOKEN_KEY))();

const listeners = new Set();

function notify() {
  listeners.forEach((fn) => fn());
}

export function getAccessToken() {
  return _accessToken;
}

export function getJudgeAccessToken() {
  return _judgeAccessToken;
}

export function getModelistProfile() {
  return _modelistProfile;
}

export function getJudgeProfile() {
  return _judgeProfile;
}

export function getModelistRefreshToken() {
  return _modelistRefreshToken;
}

export function getJudgeRefreshToken() {
  return _judgeRefreshToken;
}

export function setModelistSession(accessToken, modelist, refreshToken) {
  _accessToken = accessToken;
  _modelistProfile = modelist;
  _modelistRefreshToken = refreshToken || null;
  _judgeProfile = null;
  _judgeAccessToken = null;
  _judgeRefreshToken = null;
  writeStorage(MODELIST_ACCESS_TOKEN_KEY, accessToken);
  writeStorage(MODELIST_PROFILE_KEY, modelist, true);
  writeStorage(MODELIST_REFRESH_TOKEN_KEY, refreshToken);
  writeStorage(JUDGE_ACCESS_TOKEN_KEY, null);
  writeStorage(JUDGE_PROFILE_KEY, null);
  writeStorage(JUDGE_REFRESH_TOKEN_KEY, null);
  notify();
}

export function setJudgeSession(accessToken, judge, event, refreshToken) {
  _judgeAccessToken = accessToken;
  _judgeProfile = { ...judge, event };
  _judgeRefreshToken = refreshToken || null;
  _accessToken = null;
  _modelistProfile = null;
  _modelistRefreshToken = null;
  writeStorage(JUDGE_ACCESS_TOKEN_KEY, accessToken);
  writeStorage(JUDGE_PROFILE_KEY, _judgeProfile, true);
  writeStorage(JUDGE_REFRESH_TOKEN_KEY, refreshToken);
  writeStorage(MODELIST_ACCESS_TOKEN_KEY, null);
  writeStorage(MODELIST_PROFILE_KEY, null);
  writeStorage(MODELIST_REFRESH_TOKEN_KEY, null);
  notify();
}

export function clearSession() {
  _accessToken = null;
  _judgeAccessToken = null;
  _modelistProfile = null;
  _judgeProfile = null;
  _modelistRefreshToken = null;
  _judgeRefreshToken = null;
  writeStorage(MODELIST_ACCESS_TOKEN_KEY, null);
  writeStorage(MODELIST_PROFILE_KEY, null);
  writeStorage(MODELIST_REFRESH_TOKEN_KEY, null);
  writeStorage(JUDGE_ACCESS_TOKEN_KEY, null);
  writeStorage(JUDGE_PROFILE_KEY, null);
  writeStorage(JUDGE_REFRESH_TOKEN_KEY, null);
  notify();
}

export function onSessionChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
