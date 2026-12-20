/** Web group links (https://…/g/<id>) open here when the app is installed. */
import { Redirect, useLocalSearchParams } from 'expo-router';

export default function GroupLink() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={{ pathname: '/group/[id]', params: { id } }} />;
}
