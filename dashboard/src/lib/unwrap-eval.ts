// @react-jvectormap/core ships a webpack development build that wraps each
// module in eval(), which the Content-Security-Policy blocks.
export function unwrapEval(code: string): string {
  return code.replace(/^eval\((".*")\);$/gm, (_match, literal: string) => {
    const source: string = JSON.parse(literal);
    return source.replace(/\n\/\/# sourceURL=.*$/, "\n");
  });
}
