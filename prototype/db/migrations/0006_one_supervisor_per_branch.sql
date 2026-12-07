-- للفرع مشرف واحد فقط، وللمشرف أن يشرف على أكثر من فرع (قرار صاحب المشروع، 7 ديسمبر 2026).
-- لا يُمسّ أي سجل. وإن وُجد فرع بمشرفين يتوقف الترحيل كله حتى يُختار أحدهما.
alter table supervisor_branches
  add constraint supervisor_branches_one_per_branch unique (branch_id);
