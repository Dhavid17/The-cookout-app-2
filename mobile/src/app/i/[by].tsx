/** Web invite links (https://…/i/<user id>) open here when the app is installed. */
import { Redirect, useLocalSearchParams } from 'expo-router';

export default function InviteWebLink() {
  const { by } = useLocalSearchParams<{ by: string }>();
  return <Redirect href={{ pathname: '/invite/[by]', params: { by } }} />;
}
