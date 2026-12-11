Component({
  data: {
    selected: 0,
    tabs: [
      {title: '首页', path: '/pages/index/index', icon: 'home'},
      {title: '投档线', path: '/pages/colleges/index', icon: 'chart'},
      {title: '我的方案', path: '/pages/records/index', icon: 'file'},
    ],
  },
  methods: {
    switchTab(event) { wx.switchTab({url: this.data.tabs[event.currentTarget.dataset.index].path}); },
  },
});
