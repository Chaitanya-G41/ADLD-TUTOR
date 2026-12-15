import { PreLabPassport } from '../components/prelab/PreLabPassport';
import type { AuthSession } from '../types/domain';

export function PreLabPage({ session = null }: { session?: AuthSession | null }) {
  return <PreLabPassport session={session} />;
}
