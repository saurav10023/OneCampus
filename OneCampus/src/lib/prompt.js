export const isWithdrawn = (r) => r?.status === 'withdrawn' || Boolean(r?.withdrawnAt) || r?.isActive === false;
