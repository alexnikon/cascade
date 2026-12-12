export function retryPageLoad(_error, retry, fail, attempts) {
  if (attempts === 1) {
    setTimeout(retry, 500);
  } else {
    fail();
  }
}
