export function normalizeEmailAccount(input: string): string {
  const trimmed = (input ?? '').trim();
  const account = trimmed.match(/^(.+)@sjtu\.edu\.cn$/i)?.[1] ?? trimmed;
  if (!account || account.includes('@') || /\s/.test(account)) {
    throw new Error('请输入交大邮箱用户名或 @sjtu.edu.cn 邮箱');
  }
  return account.toLowerCase();
}

export function validateEmailCode(input: string): string {
  const code = (input ?? '').trim();
  if (!/^\d{6}$/.test(code)) {
    throw new Error('验证码应为 6 位数字');
  }
  return code;
}
