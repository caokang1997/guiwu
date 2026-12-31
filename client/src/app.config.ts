export default defineAppConfig({
  pages: [
    'pages/home/index',
    'pages/items/index',
    'pages/item-detail/index',
    'pages/item-form/index',
    'pages/locations/index',
    'pages/location-edit/index',
    'pages/profile/index'
  ],
  window: {
    backgroundColor: '#f4f1e8',
    backgroundTextStyle: 'dark',
    navigationBarBackgroundColor: '#f4f1e8',
    navigationBarTitleText: '归物 GUIWU',
    navigationBarTextStyle: 'black',
    navigationStyle: 'custom'
  }
})
