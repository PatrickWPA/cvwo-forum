// formatDate turns an ISO date from the backend into a readable local date and time.
export function formatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleString();
}