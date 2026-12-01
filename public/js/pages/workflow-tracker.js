/** Step-by-step tracker for one case. */
IP.page('workflow-tracker', () => {
  const selector = document.getElementById('trackerSelector');
  const draw = () => IP.tracker(IP.visibleRequests(), '', IP.queryId());
  IP.departmentFilter(selector.parentElement, draw);
  draw();
});
