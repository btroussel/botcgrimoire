// React Native components that neither the app nor its libraries draw. Expo Router asks for the
// whole library, so without this list every page would download them: metro.config.js leaves them
// out of the bundle, and eslint.config.js refuses an import of one. Take a name off to use it.
module.exports = [
  'Button', 'CheckBox', 'FlatList', 'ImageBackground', 'KeyboardAvoidingView', 'Picker', 'ProgressBar',
  'SafeAreaView', 'SectionList', 'Switch', 'Touchable', 'TouchableHighlight', 'TouchableNativeFeedback',
  'TouchableOpacity', 'TouchableWithoutFeedback', 'VirtualizedList',
]
