import { defineClientConfig } from 'vuepress/client';
import CrossbarSimulator from './components/CrossbarSimulator.vue';
import AdcSamplingCalculator from './components/AdcSamplingCalculator.vue';
import KnowledgeOverview from './components/KnowledgeOverview.vue';

export default defineClientConfig({
  enhance({ app, router }) {
    app.component('AdcSamplingCalculator', AdcSamplingCalculator);
    app.component('KnowledgeOverview', KnowledgeOverview);
    app.component('CrossbarSimulator', CrossbarSimulator);
    // Vue Router calculates its own scroll position; CSS scroll-margin alone
    // does not offset those jumps beneath the fixed Hope navbar.
    router.options.scrollBehavior = (to, _from, savedPosition) => {
      if (savedPosition) return savedPosition;
      return to.hash ? { el: to.hash, top: 80 } : { top: 0 };
    };
  },
});
