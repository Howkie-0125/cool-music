import { createRouter, createWebHashHistory } from 'vue-router';
import Discover from '@/views/Discover.vue';
import Ranking from '@/views/Ranking.vue';
import Search from '@/views/Search.vue';
import Library from '@/views/Library.vue';
import Settings from '@/views/Settings.vue';
import PlaylistDetail from '@/views/PlaylistDetail.vue';
import CloudDrive from '@/views/CloudDrive.vue';
import DailyRecommend from '@/views/DailyRecommend.vue';

const routes = [
    { path: '/', name: 'discover', component: Discover, meta: { title: '发现音乐' } },
    { path: '/daily', name: 'daily', component: DailyRecommend, meta: { title: '每日推荐' } },
    { path: '/ranking', name: 'ranking', component: Ranking, meta: { title: '排行榜' } },
    { path: '/search', name: 'search', component: Search, meta: { title: '搜索' } },
    { path: '/library', name: 'library', component: Library, meta: { title: '我的音乐' } },
    { path: '/playlist', name: 'playlist', component: PlaylistDetail, meta: { title: '歌单' } },
    { path: '/cloud', name: 'cloud', component: CloudDrive, meta: { title: '云盘' } },
    { path: '/settings', name: 'settings', component: Settings, meta: { title: '设置' } }
];

export default createRouter({
    history: createWebHashHistory(),
    routes
});
