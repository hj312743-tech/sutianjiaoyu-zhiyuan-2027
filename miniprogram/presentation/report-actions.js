const labels = [
  ['缺少相对稳妥', '补充稳妥志愿'],
  ['冲刺志愿偏多', '平衡志愿梯度'],
  ['部分后位志愿', '调整志愿顺序'],
  ['部分专业缺少', '补充可比投档数据'],
  ['还有 ', '补充意向志愿'],
  ['2027 计划', '核对2027招生计划'],
];
module.exports = function actionLabel(suggestion) {
  const match = labels.find(entry => suggestion.indexOf(entry[0]) >= 0);
  return match ? match[1] : suggestion.split('。')[0];
};
