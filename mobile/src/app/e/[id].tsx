/** Share links (https://…/e/<id>) open here when the app is installed; go straight to the event. */
import { Redirect, useLocalSearchParams } from 'expo-router';

export default function SharedEvent() {
  const { id, ref } = useLocalSearchParams<{ id: string; ref?: string }>();
  return <Redirect href={{ pathname: '/event/[id]', params: ref ? { id, ref } : { id } }} />;
}
