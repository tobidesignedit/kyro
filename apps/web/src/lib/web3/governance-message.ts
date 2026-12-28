export function buildSuggestionMessage(input: {
  ticker: string;
  expectedReportDate: string;
  submittedBy: string;
  timestamp: number;
}): string {
  return `kyro ticker suggestion\nTicker: ${input.ticker.toUpperCase()}\nReport date: ${input.expectedReportDate}\nAddress: ${input.submittedBy.toLowerCase()}\nTimestamp: ${input.timestamp}`;
}
